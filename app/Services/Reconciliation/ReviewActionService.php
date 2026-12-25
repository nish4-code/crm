<?php

namespace App\Services\Reconciliation;

use App\Enums\DebtStatus;
use App\Enums\HistoryAction;
use App\Enums\PaymentStatus;
use App\Models\Client;
use App\Models\ClientAlias;
use App\Models\Debt;
use App\Models\PaymentApplication;
use App\Models\ReceivedPayment;
use App\Models\ReconciliationHistory;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class ReviewActionService
{
    public function assignPayment(string $paymentId, string $debtId, string $userId, bool $saveAlias = true): ReceivedPayment
    {
        return DB::transaction(function () use ($paymentId, $debtId, $userId, $saveAlias): ReceivedPayment {
            $payment = ReceivedPayment::query()->lockForUpdate()->findOrFail($paymentId);
            $debt = Debt::query()->lockForUpdate()->findOrFail($debtId);

            if ($payment->status !== PaymentStatus::InReview) {
                throw ValidationException::withMessages([
                    'payment' => 'El pago ya no se encuentra en revisión.',
                ]);
            }

            if (! in_array($debt->status, [DebtStatus::Pending, DebtStatus::PartiallyPaid, DebtStatus::UnderReview], true)) {
                throw ValidationException::withMessages([
                    'debt_id' => 'La deuda seleccionada no está disponible para asignación.',
                ]);
            }

            $previousState = [
                'payment_status' => $payment->status->value,
                'payment_debt_id' => $payment->debt_id,
                'debt_status' => $debt->status->value,
                'debt_assigned_payment_id' => $debt->assigned_payment_id,
                'debt_paid_amount_cents' => $debt->paid_amount_cents,
                'debt_pending_balance_cents' => $debt->pending_balance_cents,
            ];

            $paymentAmount = (int) ($payment->amount_cents ?? $debt->pending_balance_cents);
            $debtBalance = $debt->pending_balance_cents > 0 ? $debt->pending_balance_cents : $debt->amount_cents;
            $appliedAmount = min($paymentAmount, $debtBalance);
            $newPaid = $debt->paid_amount_cents + $appliedAmount;
            $newBalance = max(0, $debt->amount_cents - $newPaid);
            $isPartial = $newBalance > 0 && $paymentAmount < $debtBalance;

            $debt->forceFill([
                'status' => $isPartial ? DebtStatus::PartiallyPaid : DebtStatus::Paid,
                'paid_amount_cents' => $isPartial ? $newPaid : $debt->amount_cents,
                'pending_balance_cents' => $isPartial ? $newBalance : 0,
                'assigned_payment_id' => $isPartial ? $debt->assigned_payment_id : $payment->id,
                'tie_payment_id' => null,
                'paid_at' => $isPartial ? null : $payment->payment_date,
            ])->save();

            Debt::query()
                ->where('company_id', $payment->company_id)
                ->where('tie_payment_id', $payment->id)
                ->where('id', '!=', $debt->id)
                ->update([
                    'status' => DebtStatus::Pending->value,
                    'tie_payment_id' => null,
                    'updated_at' => now(),
                ]);

            $payment->forceFill([
                'status' => PaymentStatus::Assigned,
                'debt_id' => $debt->id,
                'applied_amount_cents' => $appliedAmount,
                'available_amount_cents' => max(0, $paymentAmount - $appliedAmount),
                'resolved_by' => $userId,
                'resolved_at' => now(),
            ])->save();

            PaymentApplication::query()->create([
                'company_id' => $payment->company_id,
                'received_payment_id' => $payment->id,
                'debt_id' => $debt->id,
                'client_id' => $debt->client_id,
                'applied_amount_cents' => $appliedAmount,
                'type' => 'application',
                'user_id' => $userId,
                'notes' => $isPartial ? 'Abono parcial desde bandeja de revisión.' : 'Asignación completa.',
            ]);

            if ($saveAlias && $payment->payer_normalized !== null && $payment->payer_normalized !== '') {
                ClientAlias::query()->firstOrCreate(
                    [
                        'company_id' => $payment->company_id,
                        'client_id' => $debt->client_id,
                        'normalized_alias' => $payment->payer_normalized,
                    ],
                    [
                        'raw_alias' => $payment->payer_raw ?? $payment->payer_normalized,
                        'source' => 'assignment',
                        'created_by' => $userId,
                    ]
                );
            }

            ReconciliationHistory::query()->create([
                'company_id' => $payment->company_id,
                'received_payment_id' => $payment->id,
                'debt_id' => $debt->id,
                'user_id' => $userId,
                'action' => $isPartial ? HistoryAction::PartialApplied : HistoryAction::ManuallyAssigned,
                'reason' => $isPartial
                    ? 'Abono parcial aplicado manualmente.'
                    : ($saveAlias ? 'Asignación manual con guardado de alias.' : 'Asignación manual.'),
                'previous_state' => $previousState,
                'new_state' => [
                    'payment_status' => PaymentStatus::Assigned->value,
                    'payment_debt_id' => $debt->id,
                    'debt_status' => $debt->status->value,
                    'applied_amount_cents' => $appliedAmount,
                    'pending_balance_cents' => $debt->pending_balance_cents,
                ],
            ]);

            return $payment->fresh(['debt.client', 'receivingAccount']);
        });
    }

    public function applyMultiplePayments(
        string $paymentId,
        array $applications,
        string $userId,
        bool $saveAlias = true,
        bool $sendExcessToCredit = true,
    ): ReceivedPayment {
        return DB::transaction(function () use (
            $paymentId,
            $applications,
            $userId,
            $saveAlias,
            $sendExcessToCredit
        ): ReceivedPayment {
            $payment = ReceivedPayment::query()->lockForUpdate()->findOrFail($paymentId);

            if ($payment->status !== PaymentStatus::InReview) {
                throw ValidationException::withMessages([
                    'payment' => 'El pago ya no se encuentra en revisión.',
                ]);
            }

            $totalPaymentAmount = (int) ($payment->amount_cents ?? 0);
            if ($totalPaymentAmount <= 0) {
                throw ValidationException::withMessages([
                    'payment' => 'El pago no tiene un monto válido para distribuir.',
                ]);
            }

            $requestedSum = 0;
            foreach ($applications as $item) {
                $requestedSum += (int) $item['amount_cents'];
            }

            if ($requestedSum <= 0 || $requestedSum > $totalPaymentAmount) {
                throw ValidationException::withMessages([
                    'applications' => 'La suma distribuida debe ser mayor a cero y no superar el monto del pago.',
                ]);
            }

            $firstDebtId = null;
            $firstClientId = null;
            $appliedDetails = [];

            foreach ($applications as $item) {
                $debt = Debt::query()->lockForUpdate()->findOrFail((string) $item['debt_id']);
                $amountToApply = (int) $item['amount_cents'];

                if (! in_array($debt->status, [DebtStatus::Pending, DebtStatus::PartiallyPaid, DebtStatus::UnderReview], true)) {
                    throw ValidationException::withMessages([
                        'applications' => "La deuda #{$debt->id} no está disponible para aplicar pagos.",
                    ]);
                }

                $currentBalance = $debt->pending_balance_cents > 0 ? $debt->pending_balance_cents : $debt->amount_cents;
                if ($amountToApply > $currentBalance) {
                    throw ValidationException::withMessages([
                        'applications' => "El monto supera el saldo pendiente de {$debt->concept}.",
                    ]);
                }

                $newPaid = $debt->paid_amount_cents + $amountToApply;
                $newBalance = max(0, $debt->amount_cents - $newPaid);
                $settled = $newBalance === 0;

                $debt->forceFill([
                    'status' => $settled ? DebtStatus::Paid : DebtStatus::PartiallyPaid,
                    'paid_amount_cents' => $newPaid,
                    'pending_balance_cents' => $newBalance,
                    'tie_payment_id' => null,
                    'paid_at' => $settled ? $payment->payment_date : null,
                ])->save();

                PaymentApplication::query()->create([
                    'company_id' => $payment->company_id,
                    'received_payment_id' => $payment->id,
                    'debt_id' => $debt->id,
                    'client_id' => $debt->client_id,
                    'applied_amount_cents' => $amountToApply,
                    'type' => 'application',
                    'user_id' => $userId,
                    'notes' => 'Distribución múltiple o parcial.',
                ]);

                if ($firstDebtId === null) {
                    $firstDebtId = $debt->id;
                    $firstClientId = $debt->client_id;
                }

                $appliedDetails[] = [
                    'debt_id' => $debt->id,
                    'amount_cents' => $amountToApply,
                    'remaining_balance_cents' => $newBalance,
                ];
            }

            $excess = $totalPaymentAmount - $requestedSum;
            $creditApplied = 0;

            if ($excess > 0 && $sendExcessToCredit && $firstClientId !== null) {
                $client = Client::query()->lockForUpdate()->find($firstClientId);
                if ($client !== null) {
                    $client->increment('credit_balance_cents', $excess);
                    $creditApplied = $excess;

                    PaymentApplication::query()->create([
                        'company_id' => $payment->company_id,
                        'received_payment_id' => $payment->id,
                        'debt_id' => null,
                        'client_id' => $client->id,
                        'applied_amount_cents' => $excess,
                        'type' => 'credit_balance',
                        'user_id' => $userId,
                        'notes' => 'Excedente acreditado como saldo a favor del cliente.',
                    ]);
                }
            }

            Debt::query()
                ->where('company_id', $payment->company_id)
                ->where('tie_payment_id', $payment->id)
                ->update([
                    'status' => DebtStatus::Pending->value,
                    'tie_payment_id' => null,
                    'updated_at' => now(),
                ]);

            $payment->forceFill([
                'status' => PaymentStatus::Assigned,
                'debt_id' => $firstDebtId,
                'applied_amount_cents' => $requestedSum + $creditApplied,
                'available_amount_cents' => max(0, $totalPaymentAmount - $requestedSum - $creditApplied),
                'resolved_by' => $userId,
                'resolved_at' => now(),
            ])->save();

            if ($saveAlias && $firstClientId !== null && $payment->payer_normalized !== null && $payment->payer_normalized !== '') {
                ClientAlias::query()->firstOrCreate(
                    [
                        'company_id' => $payment->company_id,
                        'client_id' => $firstClientId,
                        'normalized_alias' => $payment->payer_normalized,
                    ],
                    [
                        'raw_alias' => $payment->payer_raw ?? $payment->payer_normalized,
                        'source' => 'assignment',
                        'created_by' => $userId,
                    ]
                );
            }

            ReconciliationHistory::query()->create([
                'company_id' => $payment->company_id,
                'received_payment_id' => $payment->id,
                'debt_id' => $firstDebtId,
                'user_id' => $userId,
                'action' => count($appliedDetails) > 1 ? HistoryAction::MultipleApplied : HistoryAction::PartialApplied,
                'reason' => 'Distribución manual en libro mayor N:M.',
                'previous_state' => ['payment_status' => PaymentStatus::InReview->value],
                'new_state' => [
                    'payment_status' => PaymentStatus::Assigned->value,
                    'applications' => $appliedDetails,
                    'credit_balance_cents' => $creditApplied,
                ],
            ]);

            return $payment->fresh(['debt.client', 'receivingAccount', 'applications']);
        });
    }

    public function ignorePayment(string $paymentId, string $userId, string $reason): ReceivedPayment
    {
        return DB::transaction(function () use ($paymentId, $userId, $reason): ReceivedPayment {
            $payment = ReceivedPayment::query()->lockForUpdate()->findOrFail($paymentId);

            if ($payment->status !== PaymentStatus::InReview) {
                throw ValidationException::withMessages([
                    'payment' => 'El pago ya no se encuentra en revisión.',
                ]);
            }

            $previousState = [
                'payment_status' => $payment->status->value,
                'review_reason' => $payment->review_reason?->value,
            ];

            Debt::query()
                ->where('company_id', $payment->company_id)
                ->where('tie_payment_id', $payment->id)
                ->update([
                    'status' => DebtStatus::Pending->value,
                    'tie_payment_id' => null,
                    'updated_at' => now(),
                ]);

            $payment->forceFill([
                'status' => PaymentStatus::Ignored,
                'resolved_by' => $userId,
                'resolved_at' => now(),
            ])->save();

            ReconciliationHistory::query()->create([
                'company_id' => $payment->company_id,
                'received_payment_id' => $payment->id,
                'debt_id' => null,
                'user_id' => $userId,
                'action' => HistoryAction::Ignored,
                'reason' => $reason,
                'previous_state' => $previousState,
                'new_state' => [
                    'payment_status' => PaymentStatus::Ignored->value,
                ],
            ]);

            return $payment->fresh(['receivingAccount']);
        });
    }

    public function undoPayment(string $paymentId, string $userId, ?string $reason = null): ReceivedPayment
    {
        return DB::transaction(function () use ($paymentId, $userId, $reason): ReceivedPayment {
            $payment = ReceivedPayment::query()->lockForUpdate()->findOrFail($paymentId);

            if ($payment->status === PaymentStatus::InReview) {
                throw ValidationException::withMessages([
                    'payment' => 'El pago ya está en revisión.',
                ]);
            }

            $previousState = [
                'payment_status' => $payment->status->value,
                'payment_debt_id' => $payment->debt_id,
            ];

            $debtId = $payment->debt_id;

            $applications = PaymentApplication::query()
                ->where('received_payment_id', $payment->id)
                ->whereIn('type', ['application', 'credit_balance'])
                ->get();

            if ($applications->isNotEmpty()) {
                foreach ($applications as $application) {
                    if ($application->type === 'application' && $application->debt_id !== null) {
                        $debt = Debt::query()->lockForUpdate()->find($application->debt_id);
                        if ($debt !== null) {
                            $newPaid = max(0, $debt->paid_amount_cents - $application->applied_amount_cents);
                            $newBalance = max(0, $debt->amount_cents - $newPaid);

                            $debt->forceFill([
                                'status' => $newPaid > 0 ? DebtStatus::PartiallyPaid : DebtStatus::Pending,
                                'paid_amount_cents' => $newPaid,
                                'pending_balance_cents' => $newBalance,
                                'assigned_payment_id' => $debt->assigned_payment_id === $payment->id ? null : $debt->assigned_payment_id,
                                'paid_at' => null,
                            ])->save();
                        }
                    } elseif ($application->type === 'credit_balance' && $application->client_id !== null) {
                        $client = Client::query()->lockForUpdate()->find($application->client_id);
                        if ($client !== null) {
                            $client->forceFill([
                                'credit_balance_cents' => max(0, $client->credit_balance_cents - $application->applied_amount_cents),
                            ])->save();
                        }
                    }

                    $application->forceFill(['type' => 'reversal'])->save();
                }
            } elseif (in_array($payment->status, [PaymentStatus::Assigned, PaymentStatus::AutoReconciled], true) && $debtId !== null) {
                $debt = Debt::query()->lockForUpdate()->find($debtId);

                if ($debt !== null) {
                    $previousState['debt_status'] = $debt->status->value;
                    $debt->forceFill([
                        'status' => DebtStatus::Pending,
                        'paid_amount_cents' => 0,
                        'pending_balance_cents' => $debt->amount_cents,
                        'assigned_payment_id' => null,
                        'paid_at' => null,
                    ])->save();
                }
            }

            $payment->forceFill([
                'status' => PaymentStatus::InReview,
                'debt_id' => null,
                'applied_amount_cents' => 0,
                'available_amount_cents' => (int) ($payment->amount_cents ?? 0),
                'resolved_by' => null,
                'resolved_at' => null,
            ])->save();

            ReconciliationHistory::query()->create([
                'company_id' => $payment->company_id,
                'received_payment_id' => $payment->id,
                'debt_id' => $debtId,
                'user_id' => $userId,
                'action' => HistoryAction::Reverted,
                'reason' => $reason ?? 'Reversión manual desde bandeja de revisión.',
                'previous_state' => $previousState,
                'new_state' => [
                    'payment_status' => PaymentStatus::InReview->value,
                    'payment_debt_id' => null,
                    'debt_status' => $debtId !== null ? DebtStatus::Pending->value : null,
                ],
            ]);

            return $payment->fresh(['receivingAccount']);
        });
    }
}

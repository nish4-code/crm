<?php

namespace App\Services\Reconciliation;

use App\DTOs\ReconciliationResult;
use App\Enums\DebtStatus;
use App\Enums\HistoryAction;
use App\Enums\NotificationStatus;
use App\Enums\PaymentStatus;
use App\Enums\ReviewReason;
use App\Jobs\DispatchCompanyWebhooksJob;
use App\Models\ClientAlias;
use App\Models\Debt;
use App\Models\PaymentApplication;
use App\Models\RawNotification;
use App\Models\ReceivedPayment;
use App\Models\ReceivingAccount;
use App\Models\ReconciliationHistory;
use App\Services\Notifications\PaymentAlertService;
use App\Services\Parsers\ParserResolver;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Throwable;

final class ReconciliationEngine
{
    public function __construct(
        private readonly ParserResolver $parserResolver,
        private readonly AliasNormalizer $normalizer,
        private readonly PaymentAlertService $alertService,
    ) {}

    public function processNotification(RawNotification $notification): ReconciliationResult
    {
        $result = DB::transaction(function () use ($notification): ReconciliationResult {
            $account = $notification->receivingAccount;
            $provider = $account?->provider ?? 'yape';
            $parser = $this->parserResolver->resolve($provider);
            $parsed = $parser->parse($notification->raw_title, $notification->raw_body);
            $paymentDate = $this->resolvePaymentDate($notification);

            if (! $parsed->isValid()) {
                $payment = ReceivedPayment::query()->create([
                    'company_id' => $notification->company_id,
                    'raw_notification_id' => $notification->id,
                    'receiving_account_id' => $notification->receiving_account_id,
                    'provider' => $provider,
                    'payer_raw' => $parsed->payerRaw,
                    'payer_normalized' => $parsed->payerNormalized,
                    'amount_cents' => $parsed->amountCents,
                    'security_code' => $parsed->securityCode,
                    'payment_date' => $paymentDate,
                    'status' => PaymentStatus::InReview,
                    'review_reason' => ReviewReason::IncompleteData,
                ]);

                $notification->forceFill([
                    'processing_status' => NotificationStatus::ParseError,
                    'error_detail' => 'No se pudo extraer pagador o monto válido.',
                    'processed_at' => now(),
                ])->save();

                return new ReconciliationResult($payment, PaymentStatus::InReview, ReviewReason::IncompleteData);
            }

            if ($this->isOwnAccountTransfer($notification->company_id, $parsed->payerNormalized)) {
                $payment = ReceivedPayment::query()->create([
                    'company_id' => $notification->company_id,
                    'raw_notification_id' => $notification->id,
                    'receiving_account_id' => $notification->receiving_account_id,
                    'provider' => $provider,
                    'payer_raw' => $parsed->payerRaw,
                    'payer_normalized' => $parsed->payerNormalized,
                    'amount_cents' => $parsed->amountCents,
                    'security_code' => $parsed->securityCode,
                    'payment_date' => $paymentDate,
                    'status' => PaymentStatus::Ignored,
                    'review_reason' => ReviewReason::OwnTransfer,
                    'resolved_at' => now(),
                ]);

                ReconciliationHistory::query()->create([
                    'company_id' => $notification->company_id,
                    'received_payment_id' => $payment->id,
                    'debt_id' => null,
                    'user_id' => null,
                    'action' => HistoryAction::Ignored,
                    'reason' => 'Transferencia propia detectada automáticamente.',
                    'previous_state' => ['payment_status' => null],
                    'new_state' => [
                        'payment_status' => PaymentStatus::Ignored->value,
                        'review_reason' => ReviewReason::OwnTransfer->value,
                    ],
                ]);

                $this->markNotificationProcessed($notification);

                return new ReconciliationResult($payment, PaymentStatus::Ignored, ReviewReason::OwnTransfer);
            }

            $isPossibleDuplicate = ReceivedPayment::query()
                ->where('company_id', $notification->company_id)
                ->where('receiving_account_id', $notification->receiving_account_id)
                ->where('payer_normalized', $parsed->payerNormalized)
                ->where('amount_cents', $parsed->amountCents)
                ->where('raw_notification_id', '!=', $notification->id)
                ->whereBetween('payment_date', [
                    $paymentDate->subMinutes(15),
                    $paymentDate->addMinutes(15),
                ])
                ->exists();

            if ($isPossibleDuplicate) {
                $payment = ReceivedPayment::query()->create([
                    'company_id' => $notification->company_id,
                    'raw_notification_id' => $notification->id,
                    'receiving_account_id' => $notification->receiving_account_id,
                    'provider' => $provider,
                    'payer_raw' => $parsed->payerRaw,
                    'payer_normalized' => $parsed->payerNormalized,
                    'amount_cents' => $parsed->amountCents,
                    'security_code' => $parsed->securityCode,
                    'payment_date' => $paymentDate,
                    'status' => PaymentStatus::InReview,
                    'review_reason' => ReviewReason::PossibleDuplicate,
                ]);

                $this->markNotificationProcessed($notification);

                return new ReconciliationResult($payment, PaymentStatus::InReview, ReviewReason::PossibleDuplicate);
            }

            $clientIds = ClientAlias::query()
                ->where('company_id', $notification->company_id)
                ->where('normalized_alias', $parsed->payerNormalized)
                ->pluck('client_id')
                ->unique()
                ->values();

            if ($clientIds->isEmpty()) {
                $payment = ReceivedPayment::query()->create([
                    'company_id' => $notification->company_id,
                    'raw_notification_id' => $notification->id,
                    'receiving_account_id' => $notification->receiving_account_id,
                    'provider' => $provider,
                    'payer_raw' => $parsed->payerRaw,
                    'payer_normalized' => $parsed->payerNormalized,
                    'amount_cents' => $parsed->amountCents,
                    'security_code' => $parsed->securityCode,
                    'payment_date' => $paymentDate,
                    'status' => PaymentStatus::InReview,
                    'review_reason' => ReviewReason::UnknownAlias,
                ]);

                $this->markNotificationProcessed($notification);

                return new ReconciliationResult($payment, PaymentStatus::InReview, ReviewReason::UnknownAlias);
            }

            $candidateDebts = Debt::query()
                ->where('company_id', $notification->company_id)
                ->whereIn('client_id', $clientIds)
                ->where('status', DebtStatus::Pending)
                ->where('amount_cents', $parsed->amountCents)
                ->lockForUpdate()
                ->get();

            if ($candidateDebts->count() === 1) {
                $debt = $candidateDebts->first();

                $payment = ReceivedPayment::query()->create([
                    'company_id' => $notification->company_id,
                    'raw_notification_id' => $notification->id,
                    'receiving_account_id' => $notification->receiving_account_id,
                    'provider' => $provider,
                    'payer_raw' => $parsed->payerRaw,
                    'payer_normalized' => $parsed->payerNormalized,
                    'amount_cents' => $parsed->amountCents,
                    'applied_amount_cents' => $parsed->amountCents,
                    'available_amount_cents' => 0,
                    'security_code' => $parsed->securityCode,
                    'payment_date' => $paymentDate,
                    'status' => PaymentStatus::AutoReconciled,
                    'review_reason' => null,
                    'debt_id' => $debt->id,
                    'resolved_at' => now(),
                ]);

                $debt->forceFill([
                    'status' => DebtStatus::Paid,
                    'paid_amount_cents' => $debt->amount_cents,
                    'pending_balance_cents' => 0,
                    'assigned_payment_id' => $payment->id,
                    'tie_payment_id' => null,
                    'paid_at' => $payment->payment_date,
                ])->save();

                PaymentApplication::query()->create([
                    'company_id' => $notification->company_id,
                    'received_payment_id' => $payment->id,
                    'debt_id' => $debt->id,
                    'client_id' => $debt->client_id,
                    'applied_amount_cents' => $parsed->amountCents,
                    'type' => 'application',
                    'user_id' => null,
                    'notes' => 'Auto conciliación exacta.',
                ]);

                ReconciliationHistory::query()->create([
                    'company_id' => $notification->company_id,
                    'received_payment_id' => $payment->id,
                    'debt_id' => $debt->id,
                    'user_id' => null,
                    'action' => HistoryAction::AutoReconciled,
                    'reason' => 'Coincidencia única por alias y monto exacto.',
                    'previous_state' => [
                        'debt_status' => DebtStatus::Pending->value,
                    ],
                    'new_state' => [
                        'payment_status' => PaymentStatus::AutoReconciled->value,
                        'debt_status' => DebtStatus::Paid->value,
                        'debt_id' => $debt->id,
                    ],
                ]);

                $this->markNotificationProcessed($notification);

                return new ReconciliationResult($payment, PaymentStatus::AutoReconciled, null, $debt->id);
            }

            if ($candidateDebts->count() >= 2) {
                $payment = ReceivedPayment::query()->create([
                    'company_id' => $notification->company_id,
                    'raw_notification_id' => $notification->id,
                    'receiving_account_id' => $notification->receiving_account_id,
                    'provider' => $provider,
                    'payer_raw' => $parsed->payerRaw,
                    'payer_normalized' => $parsed->payerNormalized,
                    'amount_cents' => $parsed->amountCents,
                    'security_code' => $parsed->securityCode,
                    'payment_date' => $paymentDate,
                    'status' => PaymentStatus::InReview,
                    'review_reason' => ReviewReason::AmbiguousTie,
                ]);

                $debtIds = $candidateDebts->pluck('id')->all();

                Debt::query()
                    ->where('company_id', $notification->company_id)
                    ->whereIn('id', $debtIds)
                    ->update([
                        'status' => DebtStatus::UnderReview->value,
                        'tie_payment_id' => $payment->id,
                        'updated_at' => now(),
                    ]);

                ReconciliationHistory::query()->create([
                    'company_id' => $notification->company_id,
                    'received_payment_id' => $payment->id,
                    'debt_id' => null,
                    'user_id' => null,
                    'action' => HistoryAction::MarkedUnderReview,
                    'reason' => 'Múltiples deudas coinciden con el alias y monto.',
                    'previous_state' => [
                        'debt_ids' => $debtIds,
                        'debt_status' => DebtStatus::Pending->value,
                    ],
                    'new_state' => [
                        'payment_status' => PaymentStatus::InReview->value,
                        'review_reason' => ReviewReason::AmbiguousTie->value,
                        'debt_ids' => $debtIds,
                        'debt_status' => DebtStatus::UnderReview->value,
                    ],
                ]);

                $this->markNotificationProcessed($notification);

                return new ReconciliationResult($payment, PaymentStatus::InReview, ReviewReason::AmbiguousTie);
            }

            $payment = ReceivedPayment::query()->create([
                'company_id' => $notification->company_id,
                'raw_notification_id' => $notification->id,
                'receiving_account_id' => $notification->receiving_account_id,
                'provider' => $provider,
                'payer_raw' => $parsed->payerRaw,
                'payer_normalized' => $parsed->payerNormalized,
                'amount_cents' => $parsed->amountCents,
                'security_code' => $parsed->securityCode,
                'payment_date' => $paymentDate,
                'status' => PaymentStatus::InReview,
                'review_reason' => ReviewReason::AmountMismatch,
            ]);

            $this->markNotificationProcessed($notification);

            return new ReconciliationResult($payment, PaymentStatus::InReview, ReviewReason::AmountMismatch);
        });

        if ($result->status === PaymentStatus::AutoReconciled) {
            $this->alertService->notifyPaymentEvent($notification->company_id, 'payment.auto_reconciled', [
                'amount' => MoneyParser::formatCents((int) ($result->payment->amount_cents ?? 0)),
                'payer' => $result->payment->payer_raw ?? 'Sin identificar',
                'channel' => ucfirst($result->payment->provider),
                'concept' => $result->payment->debt?->concept ?? 'Auto-conciliado',
            ]);

            DispatchCompanyWebhooksJob::dispatch($notification->company_id, 'payment.reconciled', [
                'payment_id' => $result->payment->id,
                'debt_id' => $result->debtId,
                'amount_cents' => $result->payment->amount_cents,
                'provider' => $result->payment->provider,
            ])->onQueue('webhooks');
        } elseif ($result->status === PaymentStatus::InReview) {
            $this->alertService->notifyPaymentEvent($notification->company_id, 'payment.in_review', [
                'amount' => MoneyParser::formatCents((int) ($result->payment->amount_cents ?? 0)),
                'payer' => $result->payment->payer_raw ?? 'Sin identificar',
                'channel' => ucfirst($result->payment->provider),
                'concept' => 'Requiere revisión manual ('.($result->reviewReason?->value ?? 'pending').')',
            ]);
        }

        return $result;
    }

    private function isOwnAccountTransfer(string $companyId, ?string $payerNormalized): bool
    {
        if ($payerNormalized === null) {
            return false;
        }

        $normalizedAliases = Cache::remember(
            "company:{$companyId}:own_aliases",
            now()->addMinutes(5),
            function () use ($companyId): array {
                $aliases = ReceivingAccount::query()
                    ->where('company_id', $companyId)
                    ->where('is_active', true)
                    ->whereNotNull('owner_alias')
                    ->pluck('owner_alias');

                $result = [];
                foreach ($aliases as $ownerAlias) {
                    $normalized = $this->normalizer->normalize($ownerAlias);
                    if ($normalized !== null) {
                        $result[] = $normalized;
                    }
                }

                return array_values(array_unique($result));
            }
        );

        return in_array($payerNormalized, $normalizedAliases, true);
    }

    private function resolvePaymentDate(RawNotification $notification): CarbonImmutable
    {
        $timestamp = $notification->raw_payload['device_timestamp']
            ?? $notification->raw_payload['timestamp_dispositivo']
            ?? null;

        if (is_string($timestamp) && trim($timestamp) !== '') {
            try {
                return CarbonImmutable::parse($timestamp)->setTimezone('America/Lima');
            } catch (Throwable) {
            }
        }

        return CarbonImmutable::parse($notification->received_at ?? now())->setTimezone('America/Lima');
    }

    private function markNotificationProcessed(RawNotification $notification): void
    {
        $notification->forceFill([
            'processing_status' => NotificationStatus::Processed,
            'error_detail' => null,
            'processed_at' => now(),
        ])->save();
    }
}

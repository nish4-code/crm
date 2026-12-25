<?php

namespace App\Http\Controllers\Web;

use App\Enums\DebtStatus;
use App\Enums\PaymentStatus;
use App\Http\Controllers\Controller;
use App\Models\AuditEvent;
use App\Models\Client;
use App\Models\Debt;
use App\Models\PaymentApplication;
use App\Models\PaymentPromise;
use App\Models\PortalVoucher;
use App\Models\ReceivedPayment;
use App\Services\Notifications\PaymentAlertService;
use App\Support\MoneyParser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class PortalVoucherController extends Controller
{
    public function __construct(
        private readonly PaymentAlertService $alertService,
    ) {}

    public function index(Request $request): Response
    {
        $status = $request->string('status')->toString() ?: 'pending';

        $query = PortalVoucher::query()
            ->with([
                'client:id,full_name,document_number,phone',
                'debt:id,concept,amount_cents,pending_balance_cents,due_date,status',
                'reviewer:id,name',
            ]);

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        $vouchers = $query
            ->orderByDesc('created_at')
            ->paginate(20)
            ->withQueryString()
            ->through(function (PortalVoucher $v): array {
                $matchingPayments = [];
                $duplicateWarnings = [];

                if ($v->status === 'pending') {
                    if ($v->debt !== null && $v->debt->status === DebtStatus::Paid) {
                        $duplicateWarnings[] = [
                            'type' => 'debt_already_paid',
                            'severity' => 'danger',
                            'message' => 'Esta cuota ya figura como pagada. Aprobar el voucher duplicaría el cobro.',
                        ];
                    }

                    $windowStart = ($v->created_at ?? now())->copy()->subHours(72);
                    $windowEnd = ($v->created_at ?? now())->copy()->addHours(24);

                    $candidates = ReceivedPayment::query()
                        ->with('debt:id,concept')
                        ->where('amount_cents', $v->amount_cents)
                        ->whereIn('status', [
                            PaymentStatus::AutoReconciled->value,
                            PaymentStatus::Assigned->value,
                            PaymentStatus::InReview->value,
                        ])
                        ->whereBetween('payment_date', [$windowStart, $windowEnd])
                        ->when($v->channel !== 'other', fn ($q) => $q->where('provider', $v->channel))
                        ->orderByDesc('payment_date')
                        ->limit(3)
                        ->get();

                    foreach ($candidates as $candidate) {
                        $formattedDate = $candidate->payment_date?->setTimezone('America/Lima')->format('d/m/Y H:i');
                        $matchingPayments[] = [
                            'id' => $candidate->id,
                            'provider' => $candidate->provider,
                            'payer_raw' => $candidate->payer_raw ?? 'Pagador no identificado',
                            'amount_cents' => $candidate->amount_cents,
                            'status' => $candidate->status->value,
                            'payment_date' => $formattedDate,
                            'debt_concept' => $candidate->debt?->concept,
                        ];

                        if (in_array($candidate->status, [PaymentStatus::AutoReconciled, PaymentStatus::Assigned], true)) {
                            $duplicateWarnings[] = [
                                'type' => 'already_reconciled',
                                'severity' => 'danger',
                                'message' => sprintf(
                                    'Ya existe un pago conciliado de %s (%s · %s). Verifica antes de aprobar.',
                                    MoneyParser::formatCents($candidate->amount_cents),
                                    $candidate->payer_raw ?? ucfirst($candidate->provider),
                                    $formattedDate ?? ''
                                ),
                            ];
                        } elseif ($candidate->status === PaymentStatus::InReview) {
                            $duplicateWarnings[] = [
                                'type' => 'in_review_match',
                                'severity' => 'warning',
                                'message' => sprintf(
                                    'Coincide con un pago en revisión de %s (%s). Puedes vincularlo al aprobar para no duplicar.',
                                    $candidate->payer_raw ?? ucfirst($candidate->provider),
                                    $formattedDate ?? ''
                                ),
                            ];
                        }
                    }
                }

                return [
                    'id' => $v->id,
                    'client_id' => $v->client_id,
                    'client_name' => $v->client?->full_name ?? 'Cliente',
                    'client_document' => $v->client?->document_number,
                    'client_phone' => $v->client?->phone,
                    'debt_id' => $v->debt_id,
                    'debt_concept' => $v->debt?->concept ?? 'Abono general',
                    'debt_status' => $v->debt?->status?->value,
                    'debt_amount_cents' => (int) ($v->debt?->amount_cents ?? 0),
                    'debt_balance_cents' => (int) ($v->debt?->pending_balance_cents ?? 0),
                    'debt_due_date' => $v->debt?->due_date?->format('Y-m-d'),
                    'channel' => $v->channel,
                    'operation_number' => $v->operation_number,
                    'amount_cents' => $v->amount_cents,
                    'file_url' => $v->file_path ? Storage::disk('public')->url($v->file_path) : null,
                    'status' => $v->status,
                    'notes' => $v->notes,
                    'rejection_reason' => $v->rejection_reason,
                    'review_note' => $v->review_note,
                    'reviewer_name' => $v->reviewer?->name,
                    'reviewed_at' => $v->reviewed_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
                    'created_at' => $v->created_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
                    'duplicate_warnings' => $duplicateWarnings,
                    'matching_payments' => $matchingPayments,
                ];
            });

        $counts = [
            'pending' => PortalVoucher::query()->where('status', 'pending')->count(),
            'approved' => PortalVoucher::query()->where('status', 'approved')->count(),
            'rejected' => PortalVoucher::query()->where('status', 'rejected')->count(),
            'pending_amount_cents' => (int) PortalVoucher::query()->where('status', 'pending')->sum('amount_cents'),
        ];

        return Inertia::render('Reconciliation/Vouchers', [
            'vouchers' => $vouchers,
            'counts' => $counts,
            'filters' => [
                'status' => $status,
            ],
        ]);
    }

    public function approve(Request $request, PortalVoucher $voucher): RedirectResponse
    {
        if ($voucher->status !== 'pending') {
            return back()->with('error', 'Este comprobante ya fue revisado.');
        }

        $validated = $request->validate([
            'review_note' => ['nullable', 'string', 'max:250'],
            'link_received_payment_id' => ['nullable', 'uuid'],
        ]);

        $reviewNote = ! empty($validated['review_note']) ? trim((string) $validated['review_note']) : null;
        $linkPaymentId = ! empty($validated['link_received_payment_id']) ? (string) $validated['link_received_payment_id'] : null;
        $companyId = (string) $request->user()->company_id;
        $userId = (string) $request->user()->id;
        $clientName = 'Cliente';
        $conceptSummary = 'Comprobante aprobado';
        $errorMessage = null;

        DB::transaction(function () use (
            $voucher,
            $companyId,
            $userId,
            $reviewNote,
            $linkPaymentId,
            &$clientName,
            &$conceptSummary,
            &$errorMessage
        ): void {
            $locked = PortalVoucher::query()->lockForUpdate()->findOrFail($voucher->id);

            if ($locked->status !== 'pending') {
                $errorMessage = 'Este comprobante ya fue revisado.';

                return;
            }

            if (! empty($locked->operation_number)) {
                $alreadyApproved = PortalVoucher::query()
                    ->where('id', '!=', $locked->id)
                    ->where('channel', $locked->channel)
                    ->whereRaw('LOWER(operation_number) = ?', [mb_strtolower(trim($locked->operation_number))])
                    ->where('status', 'approved')
                    ->exists();

                if ($alreadyApproved) {
                    $errorMessage = 'Ya existe otro comprobante aprobado con ese mismo canal y número de operación.';

                    return;
                }
            }

            $client = Client::query()->lockForUpdate()->findOrFail($locked->client_id);
            $clientName = $client->full_name;

            $remaining = (int) $locked->amount_cents;
            $targetDebt = $locked->debt_id
                ? Debt::query()->lockForUpdate()->find($locked->debt_id)
                : Debt::query()
                    ->lockForUpdate()
                    ->where('client_id', $client->id)
                    ->whereIn('status', [DebtStatus::Pending->value, DebtStatus::PartiallyPaid->value])
                    ->orderBy('due_date')
                    ->first();

            if ($locked->debt_id !== null && $targetDebt !== null && $targetDebt->status === DebtStatus::Paid) {
                $errorMessage = 'La cuota asociada ya está pagada. Rechaza el comprobante como duplicado para no acreditar dinero dos veces.';

                return;
            }

            $applied = 0;

            if ($targetDebt !== null && in_array($targetDebt->status, [DebtStatus::Pending, DebtStatus::PartiallyPaid, DebtStatus::UnderReview], true)) {
                $balance = $targetDebt->pending_balance_cents > 0 ? $targetDebt->pending_balance_cents : $targetDebt->amount_cents;
                $applied = min($remaining, $balance);
                $newPaid = $targetDebt->paid_amount_cents + $applied;
                $newBalance = max(0, $targetDebt->amount_cents - $newPaid);

                $targetDebt->forceFill([
                    'paid_amount_cents' => $newPaid,
                    'pending_balance_cents' => $newBalance,
                    'status' => $newBalance === 0 ? DebtStatus::Paid : DebtStatus::PartiallyPaid,
                    'paid_at' => $newBalance === 0 ? now() : null,
                    'tie_payment_id' => null,
                ])->save();

                if ($newBalance === 0) {
                    PaymentPromise::query()
                        ->where('debt_id', $targetDebt->id)
                        ->where('status', 'active')
                        ->update(['status' => 'fulfilled', 'fulfilled_at' => now()]);
                }

                $remaining -= $applied;
                $conceptSummary = $targetDebt->concept;
            }

            if ($remaining > 0) {
                $client->increment('credit_balance_cents', $remaining);
            }

            $linkedPaymentId = null;
            if ($linkPaymentId !== null) {
                $receivedPayment = ReceivedPayment::query()
                    ->lockForUpdate()
                    ->where('id', $linkPaymentId)
                    ->where('status', PaymentStatus::InReview->value)
                    ->first();

                if ($receivedPayment !== null) {
                    $appliedToPayment = min((int) $receivedPayment->amount_cents, max($applied, (int) $locked->amount_cents));
                    $receivedPayment->forceFill([
                        'status' => PaymentStatus::Assigned,
                        'debt_id' => $targetDebt?->id,
                        'applied_amount_cents' => $appliedToPayment,
                        'available_amount_cents' => max(0, (int) $receivedPayment->amount_cents - $appliedToPayment),
                        'resolved_by' => $userId,
                        'resolved_at' => now(),
                    ])->save();

                    Debt::query()
                        ->where('tie_payment_id', $receivedPayment->id)
                        ->where('status', DebtStatus::UnderReview->value)
                        ->update([
                            'status' => DebtStatus::Pending->value,
                            'tie_payment_id' => null,
                        ]);

                    if ($targetDebt !== null && $applied > 0) {
                        PaymentApplication::query()->create([
                            'company_id' => $companyId,
                            'received_payment_id' => $receivedPayment->id,
                            'debt_id' => $targetDebt->id,
                            'client_id' => $client->id,
                            'applied_amount_cents' => $applied,
                            'type' => 'application',
                            'user_id' => $userId,
                            'notes' => 'Vinculado desde comprobante del portal',
                        ]);
                    }

                    $linkedPaymentId = $receivedPayment->id;
                }
            }

            $locked->forceFill([
                'status' => 'approved',
                'reviewed_by' => $userId,
                'reviewed_at' => now(),
                'rejection_reason' => null,
                'review_note' => $reviewNote,
            ])->save();

            AuditEvent::query()->create([
                'company_id' => $companyId,
                'user_id' => $userId,
                'event' => 'voucher.approved',
                'entity_type' => 'portal_voucher',
                'entity_id' => $locked->id,
                'ip_address' => request()->ip(),
                'metadata' => [
                    'amount_cents' => $locked->amount_cents,
                    'channel' => $locked->channel,
                    'operation_number' => $locked->operation_number,
                    'review_note' => $reviewNote,
                    'linked_received_payment_id' => $linkedPaymentId,
                ],
                'created_at' => now(),
            ]);
        });

        if ($errorMessage !== null) {
            return back()->with('error', $errorMessage);
        }

        $this->alertService->notifyPaymentEvent($companyId, 'payment.manual', [
            'payer' => $clientName,
            'amount' => MoneyParser::formatCents($voucher->amount_cents),
            'channel' => ucfirst($voucher->channel).' (Voucher portal)',
            'concept' => $conceptSummary,
        ]);

        return back()->with('success', 'Comprobante aprobado y aplicado a la cartera del cliente.');
    }

    public function reject(Request $request, PortalVoucher $voucher): RedirectResponse
    {
        if ($voucher->status !== 'pending') {
            return back()->with('error', 'Este comprobante ya fue revisado.');
        }

        $validated = $request->validate([
            'rejection_reason' => ['nullable', 'string', 'max:250'],
            'review_note' => ['nullable', 'string', 'max:250'],
        ]);

        $reason = ! empty($validated['rejection_reason'])
            ? trim((string) $validated['rejection_reason'])
            : (! empty($validated['review_note']) ? trim((string) $validated['review_note']) : null);

        $voucher->update([
            'status' => 'rejected',
            'reviewed_by' => (string) $request->user()->id,
            'reviewed_at' => now(),
            'rejection_reason' => $reason,
            'review_note' => $reason,
        ]);

        AuditEvent::query()->create([
            'company_id' => (string) $request->user()->company_id,
            'user_id' => (string) $request->user()->id,
            'event' => 'voucher.rejected',
            'entity_type' => 'portal_voucher',
            'entity_id' => $voucher->id,
            'ip_address' => $request->ip(),
            'metadata' => ['rejection_reason' => $reason],
            'created_at' => now(),
        ]);

        return back()->with('success', 'Comprobante rechazado correctamente.');
    }
}

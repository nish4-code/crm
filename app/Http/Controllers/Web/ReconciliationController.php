<?php

namespace App\Http\Controllers\Web;

use App\Enums\DebtStatus;
use App\Enums\PaymentStatus;
use App\Http\Controllers\Controller;
use App\Models\Debt;
use App\Models\ReceivedPayment;
use App\Models\ReceivingAccount;
use App\Services\Imports\BankStatementImportService;
use App\Services\Reconciliation\CandidateScoringService;
use App\Services\Reconciliation\ReviewActionService;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ReconciliationController extends Controller
{
    public function __construct(
        private readonly ReviewActionService $reviewActionService,
        private readonly CandidateScoringService $scoringService,
        private readonly BankStatementImportService $statementService,
    ) {}

    public function index(): Response
    {
        $tz = 'America/Lima';
        $startOfToday = CarbonImmutable::now($tz)->startOfDay();
        $openDebtsForScoring = $this->scoringService->loadOpenDebtsForScoring();

        $pending = ReceivedPayment::query()
            ->with([
                'receivingAccount:id,name,provider',
                'tiedDebts.client:id,full_name,document_number',
            ])
            ->where('status', PaymentStatus::InReview)
            ->orderByDesc('payment_date')
            ->orderByDesc('id')
            ->paginate(15, ['*'], 'pending_page')
            ->withQueryString()
            ->through(fn (ReceivedPayment $payment): array => [
                'id' => $payment->id,
                'payer_raw' => $payment->payer_raw,
                'payer_normalized' => $payment->payer_normalized,
                'amount_cents' => $payment->amount_cents,
                'security_code' => $payment->security_code,
                'payment_date' => $payment->payment_date->setTimezone($tz)->toIso8601String(),
                'status' => $payment->status->value,
                'review_reason' => $payment->review_reason?->value,
                'account_name' => $payment->receivingAccount?->name ?? 'Sin cuenta',
                'provider' => $payment->provider,
                'tied_debts' => $payment->tiedDebts->map(fn (Debt $debt): array => [
                    'id' => $debt->id,
                    'concept' => $debt->concept,
                    'amount_cents' => $debt->amount_cents,
                    'pending_balance_cents' => $debt->pending_balance_cents,
                    'due_date' => $debt->due_date->format('Y-m-d'),
                    'client_id' => $debt->client_id,
                    'client_name' => $debt->client?->full_name ?? 'Sin cliente',
                    'client_document' => $debt->client?->document_number,
                ])->values(),
                'suggestions' => $this->scoringService->suggestForPayment($payment, $openDebtsForScoring),
            ]);

        $resolvedToday = ReceivedPayment::query()
            ->with([
                'receivingAccount:id,name',
                'debt.client:id,full_name',
                'resolver:id,name',
            ])
            ->whereIn('status', [PaymentStatus::Assigned, PaymentStatus::AutoReconciled, PaymentStatus::Ignored])
            ->where('resolved_at', '>=', $startOfToday)
            ->orderByDesc('resolved_at')
            ->orderByDesc('id')
            ->paginate(20, ['*'], 'resolved_page')
            ->withQueryString()
            ->through(fn (ReceivedPayment $payment): array => [
                'id' => $payment->id,
                'payer_raw' => $payment->payer_raw,
                'amount_cents' => $payment->amount_cents,
                'payment_date' => $payment->payment_date->setTimezone($tz)->toIso8601String(),
                'resolved_at' => $payment->resolved_at?->setTimezone($tz)->toIso8601String(),
                'status' => $payment->status->value,
                'review_reason' => $payment->review_reason?->value,
                'account_name' => $payment->receivingAccount?->name ?? 'Sin cuenta',
                'provider' => $payment->provider,
                'debt_concept' => $payment->debt?->concept,
                'client_name' => $payment->debt?->client?->full_name,
                'resolved_by' => $payment->resolver?->name ?? 'Automático',
            ]);

        $initialDebts = Debt::query()
            ->with('client:id,full_name,document_number')
            ->whereIn('status', [DebtStatus::Pending, DebtStatus::PartiallyPaid, DebtStatus::UnderReview])
            ->orderBy('due_date')
            ->limit(25)
            ->get()
            ->map(fn (Debt $debt): array => [
                'id' => $debt->id,
                'concept' => $debt->concept,
                'amount_cents' => $debt->amount_cents,
                'pending_balance_cents' => $debt->pending_balance_cents,
                'due_date' => $debt->due_date->format('Y-m-d'),
                'status' => $debt->status->value,
                'client_id' => $debt->client_id,
                'client_name' => $debt->client?->full_name ?? 'Sin cliente',
                'client_document' => $debt->client?->document_number,
            ]);

        return Inertia::render('Reconciliation/Index', [
            'pending' => $pending,
            'resolvedToday' => $resolvedToday,
            'initialDebts' => $initialDebts,
        ]);
    }

    public function assign(Request $request, ReceivedPayment $payment): RedirectResponse
    {
        $validated = $request->validate([
            'debt_id' => ['required', 'uuid'],
            'save_alias' => ['sometimes', 'boolean'],
        ]);

        $this->reviewActionService->assignPayment(
            paymentId: (string) $payment->id,
            debtId: (string) $validated['debt_id'],
            userId: (string) $request->user()->id,
            saveAlias: (bool) ($validated['save_alias'] ?? true),
        );

        return back()
            ->with('success', 'Pago asignado correctamente.')
            ->with('undo_payment_id', $payment->id);
    }

    public function applyMultiple(Request $request, ReceivedPayment $payment): RedirectResponse
    {
        $validated = $request->validate([
            'applications' => ['required', 'array', 'min:1'],
            'applications.*.debt_id' => ['required', 'uuid'],
            'applications.*.amount_cents' => ['required', 'integer', 'min:1'],
            'save_alias' => ['sometimes', 'boolean'],
            'send_excess_to_credit' => ['sometimes', 'boolean'],
        ]);

        $this->reviewActionService->applyMultiplePayments(
            paymentId: (string) $payment->id,
            applications: $validated['applications'],
            userId: (string) $request->user()->id,
            saveAlias: (bool) ($validated['save_alias'] ?? true),
            sendExcessToCredit: (bool) ($validated['send_excess_to_credit'] ?? true),
        );

        return back()
            ->with('success', 'Distribución de pago aplicada correctamente.')
            ->with('undo_payment_id', $payment->id);
    }

    public function ignore(Request $request, ReceivedPayment $payment): RedirectResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $this->reviewActionService->ignorePayment(
            paymentId: (string) $payment->id,
            userId: (string) $request->user()->id,
            reason: $validated['reason'],
        );

        return back()
            ->with('success', 'Pago marcado como ignorado.')
            ->with('undo_payment_id', $payment->id);
    }

    public function undo(Request $request, ReceivedPayment $payment): RedirectResponse
    {
        $this->reviewActionService->undoPayment(
            paymentId: (string) $payment->id,
            userId: (string) $request->user()->id,
            reason: $request->string('reason')->toString() ?: null,
        );

        return back()->with('success', 'Acción revertida. El pago volvió a revisión.');
    }

    public function importStatement(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'receiving_account_id' => ['required', 'uuid'],
            'file' => ['required', 'file', 'mimes:xlsx,xls,csv,txt', 'max:5120'],
        ]);

        $account = ReceivingAccount::query()->findOrFail((string) $validated['receiving_account_id']);
        $res = $this->statementService->import($request->file('file'), $account);

        return back()->with(
            'success',
            "Extracto procesado: {$res['processed']} movimientos ({$res['auto_reconciled']} auto-conciliados, {$res['in_review']} a revisión, {$res['duplicates']} duplicados)."
        );
    }
}

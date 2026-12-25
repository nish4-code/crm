<?php

namespace App\Http\Controllers\Web;

use App\Enums\DebtStatus;
use App\Http\Controllers\Controller;
use App\Models\AuditEvent;
use App\Models\Client;
use App\Models\CollectionNotification;
use App\Models\Debt;
use App\Models\DebtAdjustment;
use App\Models\PaymentApplication;
use App\Models\PaymentPromise;
use App\Services\Collections\CollectionNotificationService;
use App\Services\Imports\ExcelImportService;
use App\Services\Notifications\PaymentAlertService;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DebtController extends Controller
{
    public function __construct(
        private readonly ExcelImportService $excelImportService,
        private readonly CollectionNotificationService $notificationService,
        private readonly PaymentAlertService $alertService,
    ) {}

    public function index(Request $request): Response
    {
        $status = $request->string('status')->toString() ?: 'all';
        $search = trim($request->string('q')->toString());
        $today = CarbonImmutable::now('America/Lima')->format('Y-m-d');

        $query = Debt::query()->with('client:id,full_name,document_number,phone,credit_balance_cents');

        if ($status === 'pending') {
            $query->whereIn('status', [DebtStatus::Pending, DebtStatus::PartiallyPaid]);
        } elseif ($status === 'partial') {
            $query->where('status', DebtStatus::PartiallyPaid);
        } elseif ($status === 'under_review') {
            $query->where('status', DebtStatus::UnderReview);
        } elseif ($status === 'paid') {
            $query->where('status', DebtStatus::Paid);
        } elseif ($status === 'cancelled') {
            $query->where('status', DebtStatus::Cancelled);
        } elseif ($status === 'overdue') {
            $query->whereIn('status', [DebtStatus::Pending, DebtStatus::PartiallyPaid, DebtStatus::UnderReview])
                ->whereDate('due_date', '<', $today);
        }

        if ($search !== '') {
            $like = '%'.$search.'%';
            $query->where(function ($nested) use ($like): void {
                $nested->where('concept', 'like', $like)
                    ->orWhereHas('client', function ($clientQuery) use ($like): void {
                        $clientQuery->where('full_name', 'like', $like)
                            ->orWhere('document_number', 'like', $like);
                    });
            });
        }

        $filteredAgg = (clone $query)
            ->selectRaw('count(*) as filtered_count, coalesce(sum(amount_cents), 0) as filtered_cents')
            ->first();

        $debts = $query
            ->orderBy('due_date')
            ->orderByDesc('id')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (Debt $debt): array => [
                'id' => $debt->id,
                'concept' => $debt->concept,
                'amount_cents' => $debt->amount_cents,
                'paid_amount_cents' => $debt->paid_amount_cents,
                'pending_balance_cents' => $debt->pending_balance_cents,
                'due_date' => $debt->due_date->format('Y-m-d'),
                'is_overdue' => in_array($debt->status, [DebtStatus::Pending, DebtStatus::PartiallyPaid, DebtStatus::UnderReview], true)
                    && $debt->due_date->format('Y-m-d') < $today,
                'status' => $debt->status->value,
                'paid_at' => $debt->paid_at?->setTimezone('America/Lima')->toIso8601String(),
                'client_id' => $debt->client_id,
                'client_name' => $debt->client?->full_name ?? 'Sin cliente',
                'client_document' => $debt->client?->document_number,
                'client_phone' => $debt->client?->phone,
                'client_credit_balance_cents' => (int) ($debt->client?->credit_balance_cents ?? 0),
            ]);

        $clients = Client::query()
            ->where('is_active', true)
            ->orderBy('full_name')
            ->limit(25)
            ->get(['id', 'full_name', 'document_number']);

        $pending = DebtStatus::Pending->value;
        $partial = DebtStatus::PartiallyPaid->value;
        $underReview = DebtStatus::UnderReview->value;
        $paid = DebtStatus::Paid->value;

        $globalAgg = Debt::query()
            ->selectRaw(
                'coalesce(sum(case when status in (?, ?, ?) then pending_balance_cents else 0 end), 0) as pending_cents,
                coalesce(sum(case when status in (?, ?, ?) and due_date < ? then pending_balance_cents else 0 end), 0) as overdue_cents,
                coalesce(sum(case when status = ? then amount_cents else 0 end), 0) as paid_cents',
                [$pending, $partial, $underReview, $pending, $partial, $underReview, $today, $paid]
            )
            ->first();

        $summary = [
            'pending_cents' => (int) ($globalAgg->pending_cents ?? 0),
            'overdue_cents' => (int) ($globalAgg->overdue_cents ?? 0),
            'paid_cents' => (int) ($globalAgg->paid_cents ?? 0),
            'filtered_cents' => (int) ($filteredAgg->filtered_cents ?? 0),
            'filtered_count' => (int) ($filteredAgg->filtered_count ?? 0),
        ];

        return Inertia::render('Debts/Index', [
            'debts' => $debts,
            'clients' => $clients,
            'summary' => $summary,
            'filters' => [
                'status' => $status,
                'q' => $search,
            ],
        ]);
    }

    public function show(Request $request, Debt $debt): Response
    {
        $tz = 'America/Lima';
        $today = CarbonImmutable::now($tz)->format('Y-m-d');
        $debt->load(['client', 'subscription.plan']);

        $applications = PaymentApplication::query()
            ->with(['receivedPayment:id,payer_raw,provider,payment_date', 'user:id,name'])
            ->where('debt_id', $debt->id)
            ->orderByDesc('id')
            ->get()
            ->map(fn (PaymentApplication $ap): array => [
                'id' => $ap->id,
                'applied_amount_cents' => $ap->applied_amount_cents,
                'type' => $ap->type,
                'notes' => $ap->notes,
                'payer' => $ap->receivedPayment?->payer_raw ?? 'Pago manual',
                'provider' => $ap->receivedPayment?->provider ?? 'cash',
                'user' => $ap->user?->name ?? 'Automático',
                'created_at' => $ap->created_at?->setTimezone($tz)->format('Y-m-d H:i'),
            ]);

        $auditLogs = AuditEvent::query()
            ->with('user:id,name')
            ->where('entity_type', Debt::class)
            ->where('entity_id', $debt->id)
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(fn (AuditEvent $ev): array => [
                'id' => $ev->id,
                'event' => $ev->event,
                'user' => $ev->user?->name ?? 'Sistema',
                'metadata' => $ev->metadata,
                'created_at' => $ev->created_at?->setTimezone($tz)->format('Y-m-d H:i'),
            ]);

        $notifications = CollectionNotification::query()
            ->where('debt_id', $debt->id)
            ->orderByDesc('id')
            ->limit(15)
            ->get()
            ->map(fn (CollectionNotification $n): array => [
                'id' => $n->id,
                'channel' => $n->channel,
                'destination' => $n->destination,
                'message' => $n->message,
                'status' => $n->status,
                'sent_at' => $n->sent_at?->setTimezone($tz)->format('Y-m-d H:i'),
            ]);

        $isOpen = in_array($debt->status, [DebtStatus::Pending, DebtStatus::PartiallyPaid, DebtStatus::UnderReview], true);

        $adjustments = DebtAdjustment::query()
            ->with('user:id,name')
            ->where('debt_id', $debt->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (DebtAdjustment $a): array => [
                'id' => $a->id,
                'type' => $a->type,
                'amount_cents' => $a->amount_cents,
                'reason' => $a->reason,
                'user' => $a->user?->name ?? 'Sistema',
                'created_at' => $a->created_at?->setTimezone($tz)->format('Y-m-d H:i'),
            ]);

        $promises = PaymentPromise::query()
            ->with('user:id,name')
            ->where('debt_id', $debt->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (PaymentPromise $p): array => [
                'id' => $p->id,
                'promised_amount_cents' => $p->promised_amount_cents,
                'due_date' => $p->due_date->format('Y-m-d'),
                'status' => $p->status,
                'notes' => $p->notes,
                'user' => $p->user?->name ?? 'Sistema',
            ]);

        return Inertia::render('Debts/Show', [
            'debt' => [
                'id' => $debt->id,
                'concept' => $debt->concept,
                'amount_cents' => $debt->amount_cents,
                'paid_amount_cents' => $debt->paid_amount_cents,
                'pending_balance_cents' => $debt->pending_balance_cents,
                'due_date' => $debt->due_date->format('Y-m-d'),
                'is_overdue' => $isOpen && $debt->due_date->format('Y-m-d') < $today,
                'status' => $debt->status->value,
                'paid_at' => $debt->paid_at?->setTimezone($tz)->format('Y-m-d H:i'),
                'plan_name' => $debt->subscription?->plan?->name,
            ],
            'client' => [
                'id' => $debt->client->id,
                'full_name' => $debt->client->full_name,
                'document_number' => $debt->client->document_number,
                'phone' => $debt->client->phone,
                'credit_balance_cents' => (int) ($debt->client->credit_balance_cents ?? 0),
                'portal_url' => $debt->client->portal_token
                    ? $request->getSchemeAndHttpHost().'/portal/'.$debt->client->portal_token
                    : null,
            ],
            'applications' => $applications,
            'auditLogs' => $auditLogs,
            'notifications' => $notifications,
            'adjustments' => $adjustments,
            'promises' => $promises,
        ]);
    }

    public function update(Request $request, Debt $debt): RedirectResponse
    {
        $validated = $request->validate([
            'concept' => ['required', 'string', 'max:180'],
            'due_date' => ['required', 'date'],
        ]);

        $debt->update($validated);

        return back()->with('success', 'Datos de la deuda actualizados.');
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'client_id' => ['required', 'uuid'],
            'concept' => ['required', 'string', 'max:180'],
            'amount_soles' => ['required', 'string'],
            'due_date' => ['required', 'date'],
        ]);

        $client = Client::query()->findOrFail((string) $validated['client_id']);
        $amountCents = MoneyParser::solesToCents($validated['amount_soles']);

        if ($amountCents <= 0) {
            return back()->withErrors(['amount_soles' => 'El monto debe ser mayor a cero.']);
        }

        Debt::query()->create([
            'company_id' => $client->company_id,
            'client_id' => $client->id,
            'concept' => $validated['concept'],
            'amount_cents' => $amountCents,
            'paid_amount_cents' => 0,
            'pending_balance_cents' => $amountCents,
            'due_date' => $validated['due_date'],
            'status' => DebtStatus::Pending,
        ]);

        return back()->with('success', 'Deuda registrada correctamente.');
    }

    public function manualPayment(Request $request, Debt $debt): RedirectResponse
    {
        $validated = $request->validate([
            'amount_soles' => ['required', 'string'],
            'method' => ['required', 'in:cash,transfer,yape_manual,plin_manual,credit_balance'],
            'note' => ['nullable', 'string', 'max:250'],
        ]);

        $amountCents = MoneyParser::solesToCents($validated['amount_soles']);

        if ($amountCents <= 0) {
            return back()->with('error', 'El monto a registrar debe ser mayor a cero.');
        }

        DB::transaction(function () use ($debt, $amountCents, $validated, $request): void {
            $locked = Debt::query()->lockForUpdate()->findOrFail($debt->id);
            $balance = $locked->pending_balance_cents > 0 ? $locked->pending_balance_cents : $locked->amount_cents;
            $applied = min($amountCents, $balance);

            if ($validated['method'] === 'credit_balance') {
                $client = Client::query()->lockForUpdate()->findOrFail($locked->client_id);
                $applied = min($applied, $client->credit_balance_cents);
                if ($applied > 0) {
                    $client->decrement('credit_balance_cents', $applied);
                }
            }

            if ($applied <= 0) {
                return;
            }

            $newPaid = $locked->paid_amount_cents + $applied;
            $newBalance = max(0, $locked->amount_cents - $newPaid);
            $settled = $newBalance === 0;

            $locked->forceFill([
                'paid_amount_cents' => $newPaid,
                'pending_balance_cents' => $newBalance,
                'status' => $settled ? DebtStatus::Paid : DebtStatus::PartiallyPaid,
                'paid_at' => $settled ? now() : null,
            ])->save();

            AuditEvent::query()->create([
                'company_id' => $locked->company_id,
                'user_id' => $request->user()->id,
                'event' => 'debt.manual_payment',
                'entity_type' => Debt::class,
                'entity_id' => $locked->id,
                'ip_address' => $request->ip(),
                'metadata' => [
                    'method' => $validated['method'],
                    'amount_cents' => $applied,
                    'note' => $validated['note'] ?? null,
                ],
                'created_at' => now(),
            ]);
        });

        $debt->load('client');
        $this->alertService->notifyPaymentEvent($debt->company_id, 'payment.manual', [
            'amount' => MoneyParser::formatCents($amountCents),
            'payer' => $debt->client?->full_name ?? 'Cliente',
            'channel' => 'Caja manual ('.$validated['method'].')',
            'concept' => $debt->concept,
        ]);

        return back()->with('success', 'Pago manual registrado correctamente.');
    }

    public function cancel(Request $request, Debt $debt): RedirectResponse
    {
        if ($debt->status === DebtStatus::Paid) {
            return back()->with('error', 'No se puede anular una deuda ya pagada.');
        }

        $debt->forceFill([
            'status' => DebtStatus::Cancelled,
            'pending_balance_cents' => 0,
        ])->save();

        AuditEvent::query()->create([
            'company_id' => $debt->company_id,
            'user_id' => $request->user()->id,
            'event' => 'debt.cancelled',
            'entity_type' => Debt::class,
            'entity_id' => $debt->id,
            'ip_address' => $request->ip(),
            'metadata' => ['concept' => $debt->concept],
            'created_at' => now(),
        ]);

        return back()->with('success', 'Deuda anulada correctamente.');
    }

    public function bulkActions(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'action' => ['required', 'in:mark_paid,cancel,send_reminder'],
            'debt_ids' => ['required', 'array', 'min:1'],
            'debt_ids.*' => ['uuid'],
            'method' => ['nullable', 'in:cash,transfer'],
        ]);

        $debts = Debt::query()
            ->with('client')
            ->whereIn('id', $validated['debt_ids'])
            ->get();

        $processed = 0;

        DB::transaction(function () use ($debts, $validated, $request, &$processed): void {
            foreach ($debts as $debt) {
                if ($validated['action'] === 'mark_paid') {
                    if (in_array($debt->status, [DebtStatus::Pending, DebtStatus::PartiallyPaid, DebtStatus::UnderReview], true)) {
                        $debt->forceFill([
                            'status' => DebtStatus::Paid,
                            'paid_amount_cents' => $debt->amount_cents,
                            'pending_balance_cents' => 0,
                            'paid_at' => now(),
                        ])->save();
                        $processed++;
                    }
                } elseif ($validated['action'] === 'cancel') {
                    if ($debt->status !== DebtStatus::Paid && $debt->status !== DebtStatus::Cancelled) {
                        $debt->forceFill([
                            'status' => DebtStatus::Cancelled,
                            'pending_balance_cents' => 0,
                        ])->save();
                        $processed++;
                    }
                } elseif ($validated['action'] === 'send_reminder' && $debt->client !== null) {
                    $message = $this->notificationService->renderTemplate(
                        'Hola {cliente}, te recordamos tu cuota "{concepto}" por {monto} con vencimiento {vencimiento}. Consulta tu portal: {portal_url}',
                        $debt->client,
                        $debt,
                        $request->getSchemeAndHttpHost()
                    );
                    $this->notificationService->dispatch(
                        client: $debt->client,
                        debt: $debt,
                        channel: 'whatsapp',
                        message: $message,
                        userId: (string) $request->user()->id
                    );
                    $processed++;
                }
            }
        });

        $label = match ($validated['action']) {
            'mark_paid' => "{$processed} deudas marcadas como pagadas.",
            'cancel' => "{$processed} deudas anuladas.",
            default => "{$processed} recordatorios registrados y enviados.",
        };

        return back()->with('success', $label);
    }

    public function downloadTemplate(): StreamedResponse
    {
        return $this->excelImportService->generateDebtsTemplate();
    }

    public function import(Request $request): RedirectResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:xlsx,xls,csv,txt', 'max:5120'],
            'create_missing_clients' => ['sometimes', 'boolean'],
        ]);

        $summary = $this->excelImportService->importDebts(
            file: $request->file('file'),
            companyId: (string) $request->user()->company_id,
            createMissingClients: $request->boolean('create_missing_clients', true),
        );

        $totalFormatted = MoneyParser::formatCents($summary['total_amount_cents']);
        $message = "Importación completada: {$summary['created']} deudas cargadas por {$totalFormatted}.";

        return back()
            ->with('success', $message)
            ->with('import_summary', $summary);
    }
}

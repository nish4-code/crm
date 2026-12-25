<?php

namespace App\Http\Controllers\Web;

use App\Enums\DebtStatus;
use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\ClientAlias;
use App\Models\CollectionActivity;
use App\Models\CollectionNotification;
use App\Models\Debt;
use App\Models\SupportTicket;
use App\Services\Imports\ExcelImportService;
use App\Services\Reconciliation\AliasNormalizer;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ClientController extends Controller
{
    public function __construct(
        private readonly AliasNormalizer $normalizer,
        private readonly ExcelImportService $excelImportService,
    ) {}

    public function index(Request $request): Response
    {
        $search = trim($request->string('q')->toString());
        $normalizedSearch = $this->normalizer->normalize($search);

        $openStates = [DebtStatus::Pending->value, DebtStatus::PartiallyPaid->value, DebtStatus::UnderReview->value];
        $paidState = DebtStatus::Paid->value;
        $portalBase = $request->getSchemeAndHttpHost();

        $clients = Client::query()
            ->with([
                'aliases:id,client_id,raw_alias,normalized_alias,source',
                'debts' => fn ($query) => $query->orderByDesc('due_date')->limit(25),
                'subscriptions.plan:id,name,amount_cents,billing_cycle',
            ])
            ->withCount([
                'debts as pending_count' => fn ($query) => $query->whereIn('status', $openStates),
                'debts as overdue_count' => fn ($query) => $query
                    ->whereIn('status', $openStates)
                    ->whereDate('due_date', '<', now('America/Lima')->toDateString()),
                'debts as paid_count' => fn ($query) => $query->where('status', $paidState),
                'subscriptions as active_subscriptions_count' => fn ($query) => $query->where('status', 'active'),
            ])
            ->withSum(
                ['debts as pending_cents' => fn ($query) => $query->whereIn('status', $openStates)],
                'pending_balance_cents'
            )
            ->withSum(
                ['debts as paid_cents' => fn ($query) => $query->where('status', $paidState)],
                'amount_cents'
            )
            ->when($search !== '', function ($query) use ($search, $normalizedSearch): void {
                $like = '%'.$search.'%';
                $normalizedLike = '%'.($normalizedSearch ?? strtolower($search)).'%';

                $query->where(function ($nested) use ($like, $normalizedLike): void {
                    $nested->where('full_name', 'like', $like)
                        ->orWhere('document_number', 'like', $like)
                        ->orWhereHas('aliases', function ($aliasQuery) use ($normalizedLike): void {
                            $aliasQuery->where('normalized_alias', 'like', $normalizedLike);
                        });
                });
            })
            ->orderBy('full_name')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (Client $client): array => [
                'id' => $client->id,
                'full_name' => $client->full_name,
                'document_number' => $client->document_number,
                'phone' => $client->phone,
                'notes' => $client->notes,
                'is_active' => $client->is_active,
                'credit_balance_cents' => (int) ($client->credit_balance_cents ?? 0),
                'portal_url' => $client->portal_token ? $portalBase.'/portal/'.$client->portal_token : null,
                'has_portal_passcode' => $client->hasPortalPasscode(),
                'portal_passcode_type' => $client->portal_passcode_type,
                'active_subscriptions_count' => (int) ($client->active_subscriptions_count ?? 0),
                'aliases' => $client->aliases->map(fn (ClientAlias $alias): array => [
                    'id' => $alias->id,
                    'raw_alias' => $alias->raw_alias,
                    'normalized_alias' => $alias->normalized_alias,
                    'source' => $alias->source,
                ])->values(),
                'pending_count' => (int) ($client->pending_count ?? 0),
                'overdue_count' => (int) ($client->overdue_count ?? 0),
                'scoring' => (int) ($client->overdue_count ?? 0) >= 2
                    ? 'high_risk'
                    : ((int) ($client->overdue_count ?? 0) === 1 ? 'regular' : 'punctual'),
                'pending_cents' => (int) ($client->pending_cents ?? 0),
                'paid_count' => (int) ($client->paid_count ?? 0),
                'paid_cents' => (int) ($client->paid_cents ?? 0),
                'debts' => $client->debts->map(fn (Debt $debt): array => [
                    'id' => $debt->id,
                    'concept' => $debt->concept,
                    'amount_cents' => $debt->amount_cents,
                    'pending_balance_cents' => $debt->pending_balance_cents,
                    'due_date' => $debt->due_date->format('Y-m-d'),
                    'status' => $debt->status->value,
                ])->values(),
                'subscriptions' => $client->subscriptions->map(fn ($sub): array => [
                    'id' => $sub->id,
                    'plan_name' => $sub->plan?->name ?? 'Plan',
                    'billing_cycle' => $sub->plan?->billing_cycle ?? 'monthly',
                    'amount_cents' => (int) ($sub->custom_amount_cents ?? ($sub->plan?->amount_cents ?? 0)),
                    'status' => $sub->status,
                    'next_due_date' => $sub->next_due_date->format('Y-m-d'),
                ])->values(),
            ]);

        return Inertia::render('Clients/Index', [
            'clients' => $clients,
            'filters' => [
                'q' => $search,
            ],
        ]);
    }

    public function show(Request $request, Client $client): Response
    {
        $today = CarbonImmutable::now('America/Lima')->format('Y-m-d');
        $portalBase = $request->getSchemeAndHttpHost();

        $client->load([
            'aliases:id,client_id,raw_alias,normalized_alias,source',
            'debts' => fn ($query) => $query->orderByDesc('due_date')->orderByDesc('id'),
            'subscriptions.plan:id,name,amount_cents,billing_cycle',
        ]);

        $notifications = CollectionNotification::query()
            ->with('debt:id,concept')
            ->where('client_id', $client->id)
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(fn (CollectionNotification $n): array => [
                'id' => $n->id,
                'channel' => $n->channel,
                'destination' => $n->destination,
                'message' => $n->message,
                'status' => $n->status,
                'debt_concept' => $n->debt?->concept ?? '-',
                'sent_at' => $n->sent_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
            ]);

        $openStates = [DebtStatus::Pending, DebtStatus::PartiallyPaid, DebtStatus::UnderReview];
        $openDebts = $client->debts->filter(fn (Debt $d): bool => in_array($d->status, $openStates, true));
        $overdueDebts = $openDebts->filter(fn (Debt $d): bool => $d->due_date->format('Y-m-d') < $today);
        $paidDebts = $client->debts->filter(fn (Debt $d): bool => $d->status === DebtStatus::Paid);

        $activities = CollectionActivity::query()
            ->with('user:id,name')
            ->where('client_id', $client->id)
            ->orderByDesc('created_at')
            ->limit(25)
            ->get()
            ->map(fn (CollectionActivity $g): array => [
                'id' => $g->id,
                'channel' => $g->channel,
                'outcome' => $g->outcome,
                'summary' => $g->summary,
                'next_followup_at' => $g->next_followup_at?->format('Y-m-d'),
                'user' => $g->user?->name ?? 'Sistema',
                'created_at' => $g->created_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        $tickets = SupportTicket::query()
            ->with('assignee:id,name')
            ->where('client_id', $client->id)
            ->orderByDesc('created_at')
            ->limit(15)
            ->get()
            ->map(fn (SupportTicket $t): array => [
                'id' => $t->id,
                'subject' => $t->subject,
                'priority' => $t->priority,
                'status' => $t->status,
                'assignee' => $t->assignee?->name ?? 'Sin asignar',
                'created_at' => $t->created_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        return Inertia::render('Clients/Show', [
            'client' => [
                'id' => $client->id,
                'full_name' => $client->full_name,
                'document_number' => $client->document_number,
                'phone' => $client->phone,
                'notes' => $client->notes,
                'is_active' => $client->is_active,
                'credit_balance_cents' => (int) ($client->credit_balance_cents ?? 0),
                'scoring' => $overdueDebts->count() >= 2 ? 'high_risk' : ($overdueDebts->count() === 1 ? 'regular' : 'punctual'),
                'portal_url' => $client->portal_token ? $portalBase.'/portal/'.$client->portal_token : null,
                'has_portal_passcode' => $client->hasPortalPasscode(),
                'portal_passcode_type' => $client->portal_passcode_type,
                'aliases' => $client->aliases->map(fn (ClientAlias $a): array => [
                    'id' => $a->id,
                    'raw_alias' => $a->raw_alias,
                    'normalized_alias' => $a->normalized_alias,
                    'source' => $a->source,
                ])->values(),
            ],
            'summary' => [
                'pending_cents' => (int) $openDebts->sum('pending_balance_cents'),
                'overdue_cents' => (int) $overdueDebts->sum('pending_balance_cents'),
                'paid_cents' => (int) $paidDebts->sum('amount_cents'),
                'active_subscriptions' => $client->subscriptions->where('status', 'active')->count(),
            ],
            'debts' => $client->debts->map(fn (Debt $d): array => [
                'id' => $d->id,
                'concept' => $d->concept,
                'amount_cents' => $d->amount_cents,
                'paid_amount_cents' => $d->paid_amount_cents,
                'pending_balance_cents' => $d->pending_balance_cents,
                'due_date' => $d->due_date->format('Y-m-d'),
                'is_overdue' => in_array($d->status, $openStates, true) && $d->due_date->format('Y-m-d') < $today,
                'status' => $d->status->value,
            ])->values(),
            'subscriptions' => $client->subscriptions->map(fn ($sub): array => [
                'id' => $sub->id,
                'plan_name' => $sub->plan?->name ?? 'Plan',
                'billing_cycle' => $sub->plan?->billing_cycle ?? 'monthly',
                'amount_cents' => (int) ($sub->custom_amount_cents ?? ($sub->plan?->amount_cents ?? 0)),
                'status' => $sub->status,
                'next_due_date' => $sub->next_due_date->format('Y-m-d'),
            ])->values(),
            'notifications' => $notifications,
            'activities' => $activities,
            'tickets' => $tickets,
        ]);
    }

    public function toggle(Client $client): RedirectResponse
    {
        $client->update(['is_active' => ! $client->is_active]);

        return back()->with('success', $client->is_active ? 'Cliente activado.' : 'Cliente desactivado.');
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'full_name' => ['required', 'string', 'max:180'],
            'document_number' => ['nullable', 'string', 'max:20'],
            'phone' => ['nullable', 'string', 'max:20'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        Client::query()->create([
            ...$validated,
            'is_active' => true,
        ]);

        return back()->with('success', 'Cliente registrado correctamente.');
    }

    public function update(Request $request, Client $client): RedirectResponse
    {
        $validated = $request->validate([
            'full_name' => ['required', 'string', 'max:180'],
            'document_number' => ['nullable', 'string', 'max:20'],
            'phone' => ['nullable', 'string', 'max:20'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $client->update($validated);

        return back()->with('success', 'Datos del cliente actualizados.');
    }

    public function resetPortalPasscode(Client $client): RedirectResponse
    {
        $client->update([
            'portal_passcode_hash' => null,
            'portal_passcode_type' => null,
        ]);

        return back()->with('success', 'Clave del portal restablecida. El cliente podrá ingresar con su DNI y crear una nueva.');
    }

    public function storeAlias(Request $request, Client $client): RedirectResponse
    {
        $validated = $request->validate([
            'raw_alias' => ['required', 'string', 'max:150'],
        ]);

        $normalized = $this->normalizer->normalize($validated['raw_alias']);

        if ($normalized === null) {
            return back()->withErrors(['raw_alias' => 'El alias ingresado no es válido.']);
        }

        ClientAlias::query()->firstOrCreate(
            [
                'company_id' => $client->company_id,
                'client_id' => $client->id,
                'normalized_alias' => $normalized,
            ],
            [
                'raw_alias' => trim($validated['raw_alias']),
                'source' => 'manual',
                'created_by' => $request->user()->id,
            ]
        );

        return back()->with('success', 'Alias agregado al cliente.');
    }

    public function destroyAlias(Client $client, ClientAlias $alias): RedirectResponse
    {
        if ($alias->client_id !== $client->id) {
            abort(404);
        }

        $alias->delete();

        return back()->with('success', 'Alias eliminado.');
    }

    public function downloadTemplate(): StreamedResponse
    {
        return $this->excelImportService->generateClientsTemplate();
    }

    public function import(Request $request): RedirectResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:xlsx,xls,csv,txt', 'max:5120'],
        ]);

        $summary = $this->excelImportService->importClients(
            file: $request->file('file'),
            companyId: (string) $request->user()->company_id,
            userId: (string) $request->user()->id,
        );

        $message = "Importación completada: {$summary['created']} nuevos, {$summary['updated']} actualizados.";

        return back()
            ->with('success', $message)
            ->with('import_summary', $summary);
    }
}

<?php

namespace App\Http\Controllers\Web;

use App\Enums\DebtStatus;
use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Debt;
use App\Models\Plan;
use App\Models\Subscription;
use App\Services\Billing\SubscriptionBillingService;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SubscriptionController extends Controller
{
    public function __construct(
        private readonly SubscriptionBillingService $billingService,
    ) {}

    public function index(): Response
    {
        $plans = Plan::query()
            ->withCount('subscriptions')
            ->orderBy('name')
            ->get()
            ->map(fn (Plan $plan): array => [
                'id' => $plan->id,
                'name' => $plan->name,
                'description' => $plan->description,
                'amount_cents' => $plan->amount_cents,
                'billing_cycle' => $plan->billing_cycle,
                'default_due_day' => $plan->default_due_day,
                'daily_late_fee_cents' => $plan->daily_late_fee_cents,
                'is_active' => $plan->is_active,
                'subscriptions_count' => $plan->subscriptions_count,
            ]);

        $subscriptions = Subscription::query()
            ->with(['client:id,full_name,document_number', 'plan:id,name,amount_cents,billing_cycle'])
            ->orderBy('next_due_date')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (Subscription $sub): array => [
                'id' => $sub->id,
                'client_id' => $sub->client_id,
                'client_name' => $sub->client?->full_name ?? 'Sin cliente',
                'client_document' => $sub->client?->document_number,
                'plan_id' => $sub->plan_id,
                'plan_name' => $sub->plan?->name ?? 'Sin plan',
                'billing_cycle' => $sub->plan?->billing_cycle ?? 'monthly',
                'amount_cents' => $sub->custom_amount_cents ?? ($sub->plan?->amount_cents ?? 0),
                'status' => $sub->status,
                'start_date' => $sub->start_date->format('Y-m-d'),
                'next_due_date' => $sub->next_due_date->format('Y-m-d'),
                'due_day' => $sub->due_day,
                'last_generated_period' => $sub->last_generated_period,
            ]);

        $clients = Client::query()
            ->where('is_active', true)
            ->orderBy('full_name')
            ->limit(25)
            ->get(['id', 'full_name', 'document_number']);

        $mrrCents = (int) Subscription::query()
            ->join('plans', 'plans.id', '=', 'subscriptions.plan_id')
            ->where('subscriptions.status', 'active')
            ->selectRaw('coalesce(sum(coalesce(subscriptions.custom_amount_cents, plans.amount_cents)), 0) as total')
            ->value('total');

        $activeCount = Subscription::query()->where('status', 'active')->count();

        return Inertia::render('Subscriptions/Index', [
            'plans' => $plans,
            'subscriptions' => $subscriptions,
            'clients' => $clients,
            'summary' => [
                'mrr_cents' => $mrrCents,
                'active_count' => $activeCount,
                'plans_count' => $plans->count(),
            ],
        ]);
    }

    public function storePlan(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:140'],
            'description' => ['nullable', 'string', 'max:500'],
            'amount_soles' => ['required', 'string'],
            'billing_cycle' => ['required', 'in:weekly,biweekly,monthly,yearly'],
            'default_due_day' => ['required', 'integer', 'min:1', 'max:28'],
            'daily_late_fee_soles' => ['nullable', 'string'],
        ]);

        $amountCents = MoneyParser::solesToCents($validated['amount_soles']);
        $lateFeeCents = isset($validated['daily_late_fee_soles']) && trim($validated['daily_late_fee_soles']) !== ''
            ? MoneyParser::solesToCents($validated['daily_late_fee_soles'])
            : 0;

        Plan::query()->create([
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'amount_cents' => $amountCents,
            'billing_cycle' => $validated['billing_cycle'],
            'default_due_day' => (int) $validated['default_due_day'],
            'daily_late_fee_cents' => max(0, $lateFeeCents),
            'is_active' => true,
        ]);

        return back()->with('success', 'Plan registrado correctamente.');
    }

    public function storeSubscription(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'client_id' => ['required', 'uuid'],
            'plan_id' => ['required', 'uuid'],
            'start_date' => ['required', 'date'],
            'next_due_date' => ['required', 'date'],
            'due_day' => ['required', 'integer', 'min:1', 'max:28'],
            'custom_amount_soles' => ['nullable', 'string'],
        ]);

        $client = Client::query()->findOrFail((string) $validated['client_id']);
        $plan = Plan::query()->findOrFail((string) $validated['plan_id']);

        $customAmount = isset($validated['custom_amount_soles']) && trim($validated['custom_amount_soles']) !== ''
            ? MoneyParser::solesToCents($validated['custom_amount_soles'])
            : null;

        Subscription::query()->create([
            'company_id' => $client->company_id,
            'client_id' => $client->id,
            'plan_id' => $plan->id,
            'status' => 'active',
            'start_date' => $validated['start_date'],
            'next_due_date' => $validated['next_due_date'],
            'due_day' => (int) $validated['due_day'],
            'custom_amount_cents' => $customAmount,
        ]);

        return back()->with('success', 'Suscripción creada correctamente.');
    }

    public function updateStatus(Request $request, Subscription $subscription): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:active,paused,suspended,cancelled'],
        ]);

        $subscription->update(['status' => $validated['status']]);

        return back()->with('success', 'Estado de suscripción actualizado.');
    }

    public function generateCycle(): RedirectResponse
    {
        $result = $this->billingService->generatePendingInstallments();
        $total = MoneyParser::formatCents($result['total_amount_cents']);

        return back()->with(
            'success',
            "Ciclo ejecutado: {$result['generated']} cuotas generadas por {$total}."
        );
    }

    public function generateSingleInstallment(Subscription $subscription): RedirectResponse
    {
        $subscription->load(['plan', 'client']);
        $amountCents = (int) ($subscription->custom_amount_cents ?? ($subscription->plan?->amount_cents ?? 0));

        Debt::query()->create([
            'company_id' => $subscription->company_id,
            'client_id' => $subscription->client_id,
            'subscription_id' => $subscription->id,
            'concept' => ($subscription->plan?->name ?? 'Plan').' - '.$subscription->next_due_date->format('m/Y'),
            'amount_cents' => $amountCents,
            'paid_amount_cents' => 0,
            'pending_balance_cents' => $amountCents,
            'due_date' => $subscription->next_due_date->format('Y-m-d'),
            'status' => DebtStatus::Pending,
        ]);

        $next = CarbonImmutable::parse($subscription->next_due_date)->addMonthNoOverflow();
        $subscription->update([
            'last_generated_period' => $subscription->next_due_date->format('Y-m'),
            'next_due_date' => $next->format('Y-m-d'),
        ]);

        return back()->with('success', 'Cuota individual emitida para esta suscripción.');
    }
}

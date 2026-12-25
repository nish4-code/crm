<?php

namespace App\Http\Controllers\Web;

use App\Enums\DebtStatus;
use App\Http\Controllers\Controller;
use App\Models\AuditEvent;
use App\Models\Debt;
use App\Models\PaymentPromise;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class PaymentPromiseController extends Controller
{
    public function index(Request $request): Response
    {
        $status = $request->string('status')->toString() ?: 'all';
        $today = CarbonImmutable::today('America/Lima')->toDateString();

        PaymentPromise::query()
            ->where('status', 'active')
            ->whereDate('due_date', '<', $today)
            ->update(['status' => 'broken']);

        $query = PaymentPromise::query()
            ->with([
                'client:id,full_name,document_number,phone',
                'debt:id,concept,amount_cents,pending_balance_cents,due_date,status',
                'user:id,name',
            ]);

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        $promises = $query
            ->orderBy('due_date')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (PaymentPromise $p): array => [
                'id' => $p->id,
                'client_id' => $p->client_id,
                'client_name' => $p->client?->full_name ?? 'Cliente',
                'client_phone' => $p->client?->phone,
                'debt_id' => $p->debt_id,
                'debt_concept' => $p->debt?->concept ?? '-',
                'promised_amount_cents' => $p->promised_amount_cents,
                'due_date' => $p->due_date->format('Y-m-d'),
                'status' => $p->status,
                'notes' => $p->notes,
                'user_name' => $p->user?->name ?? 'Sistema',
            ]);

        $openDebts = Debt::query()
            ->with('client:id,full_name')
            ->whereIn('status', [DebtStatus::Pending->value, DebtStatus::PartiallyPaid->value])
            ->orderBy('due_date')
            ->limit(150)
            ->get()
            ->map(fn (Debt $d): array => [
                'id' => $d->id,
                'label' => ($d->client?->full_name ?? 'Cliente').' · '.$d->concept,
                'balance_cents' => $d->pending_balance_cents > 0 ? $d->pending_balance_cents : $d->amount_cents,
            ]);

        $summary = [
            'active_count' => PaymentPromise::query()->where('status', 'active')->count(),
            'active_cents' => (int) PaymentPromise::query()->where('status', 'active')->sum('promised_amount_cents'),
            'due_today_count' => PaymentPromise::query()->where('status', 'active')->whereDate('due_date', $today)->count(),
            'broken_count' => PaymentPromise::query()->where('status', 'broken')->count(),
        ];

        return Inertia::render('Collections/Promises', [
            'promises' => $promises,
            'openDebts' => $openDebts,
            'summary' => $summary,
            'filters' => [
                'status' => $status,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'debt_id' => ['required', 'uuid'],
            'due_date' => ['required', 'date'],
            'promised_amount_soles' => ['nullable', 'string'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $debt = Debt::query()->findOrFail((string) $validated['debt_id']);
        $balance = $debt->pending_balance_cents > 0 ? $debt->pending_balance_cents : $debt->amount_cents;
        $amountCents = ! empty($validated['promised_amount_soles'])
            ? MoneyParser::solesToCents((string) $validated['promised_amount_soles'])
            : $balance;

        if ($amountCents <= 0) {
            return back()->with('error', 'El monto prometido debe ser mayor a cero.');
        }

        $promise = PaymentPromise::query()->create([
            'company_id' => $debt->company_id,
            'client_id' => $debt->client_id,
            'debt_id' => $debt->id,
            'user_id' => (string) $request->user()->id,
            'promised_amount_cents' => $amountCents,
            'due_date' => $validated['due_date'],
            'status' => 'active',
            'notes' => ($validated['notes'] ?? null) ?: null,
        ]);

        AuditEvent::query()->create([
            'company_id' => $debt->company_id,
            'user_id' => (string) $request->user()->id,
            'event' => 'promise.created',
            'entity_type' => 'payment_promise',
            'entity_id' => $promise->id,
            'ip_address' => $request->ip(),
            'metadata' => [
                'debt_id' => $debt->id,
                'due_date' => $validated['due_date'],
                'amount_cents' => $amountCents,
            ],
            'created_at' => now(),
        ]);

        return back()->with('success', 'Promesa de pago registrada. Los avisos automáticos se pausarán hasta la fecha acordada.');
    }

    public function updateStatus(Request $request, PaymentPromise $promise): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:active,fulfilled,broken,cancelled'],
        ]);

        $promise->update([
            'status' => $validated['status'],
            'fulfilled_at' => $validated['status'] === 'fulfilled' ? now() : null,
        ]);

        return back()->with('success', 'Estado de promesa actualizado.');
    }

    public function split(Request $request, Debt $debt): RedirectResponse
    {
        if (! in_array($debt->status, [DebtStatus::Pending, DebtStatus::PartiallyPaid], true)) {
            return back()->with('error', 'Solo se pueden fraccionar deudas pendientes o parciales.');
        }

        $validated = $request->validate([
            'installments' => ['required', 'integer', 'min:2', 'max:12'],
            'first_due_date' => ['required', 'date'],
            'frequency' => ['required', 'in:weekly,biweekly,monthly'],
        ]);

        $installments = (int) $validated['installments'];
        $balance = $debt->pending_balance_cents > 0 ? $debt->pending_balance_cents : $debt->amount_cents;
        $baseCents = intdiv($balance, $installments);
        $remainder = $balance - ($baseCents * $installments);
        $startDate = CarbonImmutable::parse($validated['first_due_date']);

        DB::transaction(function () use ($debt, $installments, $balance, $baseCents, $remainder, $startDate, $validated, $request): void {
            $debt->forceFill([
                'status' => DebtStatus::Cancelled,
                'pending_balance_cents' => 0,
            ])->save();

            for ($i = 1; $i <= $installments; $i++) {
                $installmentCents = $baseCents + ($i === 1 ? $remainder : 0);
                $dueDate = match ($validated['frequency']) {
                    'weekly' => $startDate->addWeeks($i - 1),
                    'biweekly' => $startDate->addDays(15 * ($i - 1)),
                    default => $startDate->addMonths($i - 1),
                };

                Debt::query()->create([
                    'company_id' => $debt->company_id,
                    'client_id' => $debt->client_id,
                    'collector_id' => $debt->collector_id,
                    'concept' => "{$debt->concept} (Acuerdo {$i}/{$installments})",
                    'amount_cents' => $installmentCents,
                    'paid_amount_cents' => 0,
                    'pending_balance_cents' => $installmentCents,
                    'due_date' => $dueDate->toDateString(),
                    'status' => DebtStatus::Pending,
                ]);
            }

            AuditEvent::query()->create([
                'company_id' => $debt->company_id,
                'user_id' => (string) $request->user()->id,
                'event' => 'debt.split',
                'entity_type' => 'debt',
                'entity_id' => $debt->id,
                'ip_address' => $request->ip(),
                'metadata' => [
                    'installments' => $installments,
                    'frequency' => $validated['frequency'],
                    'original_amount_cents' => $balance,
                ],
                'created_at' => now(),
            ]);
        });

        return back()->with('success', "Deuda fraccionada en {$installments} cuotas acordadas.");
    }
}

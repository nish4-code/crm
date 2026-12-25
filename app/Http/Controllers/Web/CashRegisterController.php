<?php

namespace App\Http\Controllers\Web;

use App\Enums\PaymentStatus;
use App\Http\Controllers\Controller;
use App\Models\AuditEvent;
use App\Models\CashMovement;
use App\Models\CashShift;
use App\Models\ReceivedPayment;
use App\Support\MoneyParser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CashRegisterController extends Controller
{
    public function index(): Response
    {
        $openShift = CashShift::query()
            ->with(['user:id,name', 'branch:id,name'])
            ->where('status', 'open')
            ->orderByDesc('id')
            ->first();

        $shiftSummary = null;
        if ($openShift !== null) {
            $cashCollected = $this->sumCashSince($openShift->opened_at);
            $digitalCollected = $this->sumDigitalSince($openShift->opened_at);
            $expenses = $this->sumMovements($openShift->id, 'expense');
            $extraIncome = $this->sumMovements($openShift->id, 'extra_income');

            $shiftSummary = [
                'id' => $openShift->id,
                'user' => $openShift->user?->name ?? '-',
                'branch' => $openShift->branch?->name ?? 'Principal',
                'opened_at' => $openShift->opened_at->setTimezone('America/Lima')->format('Y-m-d H:i'),
                'opening_amount_cents' => $openShift->opening_amount_cents,
                'cash_collected_cents' => $cashCollected,
                'expenses_cents' => $expenses,
                'extra_income_cents' => $extraIncome,
                'expected_cash_cents' => $openShift->opening_amount_cents + $cashCollected + $extraIncome - $expenses,
                'digital_reconciled_cents' => $digitalCollected,
            ];
        }

        $movements = CashMovement::query()
            ->with('user:id,name')
            ->orderByDesc('occurred_at')
            ->limit(40)
            ->get()
            ->map(fn (CashMovement $m): array => [
                'id' => $m->id,
                'type' => $m->type,
                'category' => $m->category,
                'amount_cents' => $m->amount_cents,
                'description' => $m->description,
                'receipt_reference' => $m->receipt_reference,
                'user' => $m->user?->name ?? '-',
                'date' => $m->occurred_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
            ]);

        $history = CashShift::query()
            ->with(['user:id,name', 'branch:id,name'])
            ->where('status', 'closed')
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(fn (CashShift $t): array => [
                'id' => $t->id,
                'user' => $t->user?->name ?? '-',
                'branch' => $t->branch?->name ?? 'Principal',
                'opened_at' => $t->opened_at->setTimezone('America/Lima')->format('Y-m-d H:i'),
                'closed_at' => $t->closed_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
                'opening_amount_cents' => $t->opening_amount_cents,
                'expected_cash_cents' => $t->expected_cash_cents,
                'counted_cash_cents' => (int) ($t->counted_cash_cents ?? 0),
                'difference_cents' => (int) ($t->difference_cents ?? 0),
                'digital_reconciled_cents' => $t->digital_reconciled_cents,
                'notes' => $t->notes,
            ]);

        return Inertia::render('CashRegister/Index', [
            'openShift' => $shiftSummary,
            'history' => $history,
            'movements' => $movements,
        ]);
    }

    public function storeMovement(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'in:expense,extra_income'],
            'category' => ['required', 'in:operating_expense,supplier,refund,bank_withdrawal,other'],
            'amount_soles' => ['required', 'string'],
            'description' => ['required', 'string', 'max:220'],
            'receipt_reference' => ['nullable', 'string', 'max:80'],
        ]);

        $amountCents = MoneyParser::solesToCents($validated['amount_soles']);
        if ($amountCents <= 0) {
            return back()->with('error', 'El monto del movimiento debe ser mayor a cero.');
        }

        $openShift = CashShift::query()->where('status', 'open')->orderByDesc('id')->first();

        CashMovement::query()->create([
            'company_id' => (string) $request->user()->company_id,
            'cash_shift_id' => $openShift?->id,
            'user_id' => (string) $request->user()->id,
            'type' => $validated['type'],
            'category' => $validated['category'],
            'amount_cents' => $amountCents,
            'description' => trim($validated['description']),
            'receipt_reference' => ! empty($validated['receipt_reference']) ? trim((string) $validated['receipt_reference']) : null,
            'occurred_at' => now(),
        ]);

        return back()->with('success', $validated['type'] === 'expense' ? 'Egreso registrado en caja.' : 'Ingreso extra registrado en caja.');
    }

    public function destroyMovement(CashMovement $movement): RedirectResponse
    {
        $movement->delete();

        return back()->with('success', 'Movimiento de caja eliminado.');
    }

    public function open(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'opening_amount_soles' => ['required', 'string'],
        ]);

        if (CashShift::query()->where('status', 'open')->exists()) {
            return back()->with('error', 'Ya existe un turno de caja abierto.');
        }

        $openingAmount = max(0, MoneyParser::solesToCents($validated['opening_amount_soles']));

        CashShift::query()->create([
            'company_id' => $request->user()->company_id,
            'branch_id' => $request->user()->branch_id,
            'user_id' => $request->user()->id,
            'status' => 'open',
            'opening_amount_cents' => $openingAmount,
            'expected_cash_cents' => $openingAmount,
            'digital_reconciled_cents' => 0,
            'opened_at' => now(),
        ]);

        return back()->with('success', 'Turno de caja abierto correctamente.');
    }

    public function close(Request $request, CashShift $shift): RedirectResponse
    {
        if ($shift->status !== 'open') {
            return back()->with('error', 'Este turno ya fue cerrado.');
        }

        $validated = $request->validate([
            'counted_cash_soles' => ['required', 'string'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $cashCollected = $this->sumCashSince($shift->opened_at);
        $digitalCollected = $this->sumDigitalSince($shift->opened_at);
        $expenses = $this->sumMovements($shift->id, 'expense');
        $extraIncome = $this->sumMovements($shift->id, 'extra_income');
        $expected = $shift->opening_amount_cents + $cashCollected + $extraIncome - $expenses;
        $counted = max(0, MoneyParser::solesToCents($validated['counted_cash_soles']));
        $difference = $counted - $expected;

        $shift->update([
            'status' => 'closed',
            'expected_cash_cents' => $expected,
            'counted_cash_cents' => $counted,
            'difference_cents' => $difference,
            'digital_reconciled_cents' => $digitalCollected,
            'notes' => $validated['notes'] ?? null,
            'closed_at' => now(),
        ]);

        return back()->with('success', 'Turno de caja cerrado y arqueo registrado.');
    }

    private function sumCashSince($since): int
    {
        $events = AuditEvent::query()
            ->where('event', 'debt.manual_payment')
            ->where('created_at', '>=', $since)
            ->get(['metadata']);

        $total = 0;
        foreach ($events as $ev) {
            if (($ev->metadata['method'] ?? '') === 'cash') {
                $total += (int) ($ev->metadata['amount_cents'] ?? 0);
            }
        }

        return $total;
    }

    private function sumMovements(string $shiftId, string $type): int
    {
        return (int) CashMovement::query()
            ->where('cash_shift_id', $shiftId)
            ->where('type', $type)
            ->sum('amount_cents');
    }

    private function sumDigitalSince($since): int
    {
        return (int) ReceivedPayment::query()
            ->whereIn('status', [PaymentStatus::AutoReconciled, PaymentStatus::Assigned])
            ->where('payment_date', '>=', $since)
            ->sum('amount_cents');
    }
}

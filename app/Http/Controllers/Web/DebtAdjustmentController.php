<?php

namespace App\Http\Controllers\Web;

use App\Enums\DebtStatus;
use App\Http\Controllers\Controller;
use App\Models\AuditEvent;
use App\Models\Debt;
use App\Models\DebtAdjustment;
use App\Support\MoneyParser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DebtAdjustmentController extends Controller
{
    public function store(Request $request, Debt $debt): RedirectResponse
    {
        if (! in_array($debt->status, [DebtStatus::Pending, DebtStatus::PartiallyPaid], true)) {
            return back()->with('error', 'Solo se pueden aplicar ajustes a deudas abiertas.');
        }

        $validated = $request->validate([
            'type' => ['required', 'in:late_fee,discount,waiver'],
            'amount_soles' => ['required', 'string'],
            'reason' => ['required', 'string', 'max:220'],
        ]);

        $amountCents = MoneyParser::solesToCents($validated['amount_soles']);
        if ($amountCents <= 0) {
            return back()->with('error', 'El monto del ajuste debe ser mayor a cero.');
        }

        DB::transaction(function () use ($debt, $validated, $amountCents, $request): void {
            $locked = Debt::query()->lockForUpdate()->findOrFail($debt->id);
            $balance = $locked->pending_balance_cents > 0 ? $locked->pending_balance_cents : $locked->amount_cents;

            if ($validated['type'] === 'late_fee') {
                $applied = $amountCents;
                $locked->forceFill([
                    'amount_cents' => $locked->amount_cents + $applied,
                    'pending_balance_cents' => $balance + $applied,
                ])->save();
            } else {
                $applied = min($amountCents, $balance);
                $newBalance = max(0, $balance - $applied);
                $newAmount = max($locked->paid_amount_cents, $locked->amount_cents - $applied);

                $locked->forceFill([
                    'amount_cents' => $newAmount,
                    'pending_balance_cents' => $newBalance,
                    'status' => $newBalance === 0 ? DebtStatus::Paid : $locked->status,
                    'paid_at' => $newBalance === 0 ? now() : $locked->paid_at,
                ])->save();
            }

            DebtAdjustment::query()->create([
                'company_id' => $locked->company_id,
                'debt_id' => $locked->id,
                'user_id' => (string) $request->user()->id,
                'type' => $validated['type'],
                'amount_cents' => $applied,
                'reason' => trim($validated['reason']),
            ]);

            AuditEvent::query()->create([
                'company_id' => $locked->company_id,
                'user_id' => (string) $request->user()->id,
                'event' => 'debt.adjustment_'.$validated['type'],
                'entity_type' => Debt::class,
                'entity_id' => $locked->id,
                'ip_address' => $request->ip(),
                'metadata' => [
                    'type' => $validated['type'],
                    'amount_cents' => $applied,
                    'reason' => trim($validated['reason']),
                ],
                'created_at' => now(),
            ]);
        });

        return back()->with('success', 'Ajuste registrado y aplicado a la deuda.');
    }
}

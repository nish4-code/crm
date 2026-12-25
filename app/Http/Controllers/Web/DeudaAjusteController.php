<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Http\Controllers\Controller;
use App\Models\AuditoriaEvento;
use App\Models\Deuda;
use App\Models\DeudaAjuste;
use App\Support\MoneyParser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DeudaAjusteController extends Controller
{
    public function store(Request $request, Deuda $deuda): RedirectResponse
    {
        if (! in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada], true)) {
            return back()->with('error', 'Solo se pueden aplicar ajustes a deudas abiertas.');
        }

        $validated = $request->validate([
            'tipo' => ['required', 'in:mora,descuento,condonacion'],
            'monto_soles' => ['required', 'string'],
            'motivo' => ['required', 'string', 'max:220'],
        ]);

        $montoCents = MoneyParser::solesToCents($validated['monto_soles']);
        if ($montoCents <= 0) {
            return back()->with('error', 'El monto del ajuste debe ser mayor a cero.');
        }

        DB::transaction(function () use ($deuda, $validated, $montoCents, $request): void {
            $locked = Deuda::query()->lockForUpdate()->findOrFail($deuda->id);
            $saldo = $locked->saldo_pendiente_cents > 0 ? $locked->saldo_pendiente_cents : $locked->monto_cents;

            if ($validated['tipo'] === 'mora') {
                $aplicado = $montoCents;
                $locked->forceFill([
                    'monto_cents' => $locked->monto_cents + $aplicado,
                    'saldo_pendiente_cents' => $saldo + $aplicado,
                ])->save();
            } else {
                $aplicado = min($montoCents, $saldo);
                $nuevoSaldo = max(0, $saldo - $aplicado);
                $nuevoMonto = max($locked->monto_pagado_cents, $locked->monto_cents - $aplicado);

                $locked->forceFill([
                    'monto_cents' => $nuevoMonto,
                    'saldo_pendiente_cents' => $nuevoSaldo,
                    'estado' => $nuevoSaldo === 0 ? DeudaEstado::Pagada : $locked->estado,
                    'pagada_at' => $nuevoSaldo === 0 ? now() : $locked->pagada_at,
                ])->save();
            }

            DeudaAjuste::query()->create([
                'empresa_id' => $locked->empresa_id,
                'deuda_id' => $locked->id,
                'usuario_id' => (string) $request->user()->id,
                'tipo' => $validated['tipo'],
                'monto_cents' => $aplicado,
                'motivo' => trim($validated['motivo']),
            ]);

            AuditoriaEvento::query()->create([
                'empresa_id' => $locked->empresa_id,
                'usuario_id' => (string) $request->user()->id,
                'evento' => 'deuda.ajuste_'.$validated['tipo'],
                'entidad_tipo' => Deuda::class,
                'entidad_id' => $locked->id,
                'ip_address' => $request->ip(),
                'metadata' => [
                    'tipo' => $validated['tipo'],
                    'monto_cents' => $aplicado,
                    'motivo' => trim($validated['motivo']),
                ],
                'created_at' => now(),
            ]);
        });

        return back()->with('success', 'Ajuste registrado y aplicado a la deuda.');
    }
}

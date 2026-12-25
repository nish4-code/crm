<?php

namespace App\Services\Billing;

use App\Enums\DeudaEstado;
use App\Models\Cliente;
use App\Models\Deuda;
use App\Models\Suscripcion;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class SubscriptionBillingService
{
    public function generarCuotasPendientes(?CarbonImmutable $fechaCorte = null): array
    {
        $corte = ($fechaCorte ?? CarbonImmutable::now('America/Lima'))->addDays(7)->endOfDay();

        $suscripciones = Suscripcion::query()
            ->with(['plan', 'cliente'])
            ->where('estado', 'activa')
            ->whereDate('proximo_vencimiento', '<=', $corte->format('Y-m-d'))
            ->get();

        $generadas = 0;
        $montoTotalCents = 0;

        foreach ($suscripciones as $suscripcion) {
            if (! $suscripcion->plan || ! $suscripcion->cliente?->activo) {
                continue;
            }

            $vencimiento = CarbonImmutable::parse($suscripcion->proximo_vencimiento);
            $periodo = $vencimiento->format('Y-m');

            if ($suscripcion->ultimo_periodo_generado === $periodo) {
                continue;
            }

            $montoCents = (int) ($suscripcion->monto_personalizado_cents ?? $suscripcion->plan->monto_cents);

            DB::transaction(function () use ($suscripcion, $vencimiento, $periodo, $montoCents, &$generadas, &$montoTotalCents): void {
                $cliente = Cliente::query()->lockForUpdate()->findOrFail($suscripcion->cliente_id);
                $creditoAplicado = min((int) $cliente->saldo_favor_cents, $montoCents);
                $saldoPendiente = max(0, $montoCents - $creditoAplicado);

                if ($creditoAplicado > 0) {
                    $cliente->decrement('saldo_favor_cents', $creditoAplicado);
                }

                $estado = $saldoPendiente === 0
                    ? DeudaEstado::Pagada
                    : ($creditoAplicado > 0 ? DeudaEstado::ParcialmentePagada : DeudaEstado::Pendiente);

                Deuda::query()->create([
                    'empresa_id' => $suscripcion->empresa_id,
                    'cliente_id' => $suscripcion->cliente_id,
                    'suscripcion_id' => $suscripcion->id,
                    'concepto' => $suscripcion->plan->nombre.' - '.$vencimiento->format('m/Y'),
                    'monto_cents' => $montoCents,
                    'monto_pagado_cents' => $creditoAplicado,
                    'saldo_pendiente_cents' => $saldoPendiente,
                    'vencimiento' => $vencimiento->format('Y-m-d'),
                    'estado' => $estado,
                    'pagada_at' => $saldoPendiente === 0 ? now() : null,
                ]);

                $siguiente = $this->calculateNextDate($vencimiento, $suscripcion->plan->periodicidad, $suscripcion->dia_vencimiento);

                $suscripcion->forceFill([
                    'ultimo_periodo_generado' => $periodo,
                    'proximo_vencimiento' => $siguiente->format('Y-m-d'),
                ])->save();

                $generadas++;
                $montoTotalCents += $montoCents;
            });
        }

        return [
            'generadas' => $generadas,
            'monto_total_cents' => $montoTotalCents,
        ];
    }

    private function calculateNextDate(CarbonImmutable $current, string $periodicidad, int $dia): CarbonImmutable
    {
        return match ($periodicidad) {
            'semanal' => $current->addWeek(),
            'quincenal' => $current->addDays(15),
            'anual' => $current->addYear(),
            default => $current->addMonthNoOverflow()->day(min($dia, $current->addMonthNoOverflow()->daysInMonth)),
        };
    }
}

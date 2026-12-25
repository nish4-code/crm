<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Http\Controllers\Controller;
use App\Models\Cliente;
use App\Models\Deuda;
use Carbon\CarbonImmutable;
use Inertia\Inertia;
use Inertia\Response;

class PortalClienteController extends Controller
{
    public function show(string $token): Response
    {
        $cliente = Cliente::withoutGlobalScope('empresa')
            ->with(['empresa:id,nombre,ruc'])
            ->where('portal_token', $token)
            ->where('activo', true)
            ->firstOrFail();

        $today = CarbonImmutable::now('America/Lima')->format('Y-m-d');

        $deudas = Deuda::withoutGlobalScope('empresa')
            ->where('empresa_id', $cliente->empresa_id)
            ->where('cliente_id', $cliente->id)
            ->orderByDesc('vencimiento')
            ->limit(50)
            ->get()
            ->map(fn (Deuda $deuda): array => [
                'id' => $deuda->id,
                'concepto' => $deuda->concepto,
                'monto_cents' => $deuda->monto_cents,
                'monto_pagado_cents' => $deuda->monto_pagado_cents,
                'saldo_pendiente_cents' => $deuda->saldo_pendiente_cents,
                'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                'vencida' => in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada, DeudaEstado::EnVerificacion], true)
                    && $deuda->vencimiento->format('Y-m-d') < $today,
                'estado' => $deuda->estado->value,
                'pagada_at' => $deuda->pagada_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
            ]);

        $pendienteCents = (int) $deudas
            ->whereIn('estado', [DeudaEstado::Pendiente->value, DeudaEstado::ParcialmentePagada->value, DeudaEstado::EnVerificacion->value])
            ->sum('saldo_pendiente_cents');

        return Inertia::render('Portal/Show', [
            'empresa' => [
                'nombre' => $cliente->empresa?->nombre ?? 'Empresa',
                'ruc' => $cliente->empresa?->ruc,
            ],
            'cliente' => [
                'nombre_completo' => $cliente->nombre_completo,
                'documento' => $cliente->documento,
                'saldo_favor_cents' => $cliente->saldo_favor_cents,
            ],
            'pendienteCents' => $pendienteCents,
            'deudas' => $deudas->values(),
        ]);
    }
}

<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Cliente;
use App\Models\Deuda;
use App\Models\PagoAplicacion;
use Inertia\Inertia;
use Inertia\Response;

class ReciboController extends Controller
{
    public function show(Deuda $deuda): Response
    {
        return $this->renderRecibo($deuda);
    }

    public function showPublic(string $token, string $deudaId): Response
    {
        $cliente = Cliente::withoutGlobalScope('empresa')
            ->where('portal_token', $token)
            ->where('activo', true)
            ->firstOrFail();

        $deuda = Deuda::withoutGlobalScope('empresa')
            ->where('empresa_id', $cliente->empresa_id)
            ->where('cliente_id', $cliente->id)
            ->findOrFail($deudaId);

        return $this->renderRecibo($deuda);
    }

    private function renderRecibo(Deuda $deuda): Response
    {
        $deuda->load(['cliente', 'empresa:id,nombre,ruc']);

        $aplicaciones = PagoAplicacion::withoutGlobalScope('empresa')
            ->with('pagoRecibido:id,proveedor,pagador_raw,fecha_pago')
            ->where('empresa_id', $deuda->empresa_id)
            ->where('deuda_id', $deuda->id)
            ->where('tipo', 'aplicacion')
            ->orderBy('id')
            ->get()
            ->map(fn (PagoAplicacion $ap): array => [
                'id' => $ap->id,
                'monto_cents' => $ap->monto_aplicado_cents,
                'canal' => ucfirst($ap->pagoRecibido?->proveedor ?? 'caja'),
                'pagador' => $ap->pagoRecibido?->pagador_raw ?? 'Pago en caja',
                'fecha' => ($ap->pagoRecibido?->fecha_pago ?? $ap->created_at)?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        return Inertia::render('Recibos/Show', [
            'recibo' => [
                'numero' => 'REC-'.strtoupper(substr(str_replace('-', '', (string) $deuda->id), -8)),
                'fecha_emision' => now('America/Lima')->format('d/m/Y H:i'),
                'empresa_nombre' => $deuda->empresa?->nombre ?? 'Kobra',
                'empresa_ruc' => $deuda->empresa?->ruc,
                'cliente_nombre' => $deuda->cliente?->nombre_completo ?? 'Cliente',
                'cliente_documento' => $deuda->cliente?->documento,
                'concepto' => $deuda->concepto,
                'vencimiento' => $deuda->vencimiento->format('d/m/Y'),
                'estado' => $deuda->estado->value,
                'monto_cents' => $deuda->monto_cents,
                'monto_pagado_cents' => $deuda->monto_pagado_cents,
                'saldo_pendiente_cents' => $deuda->saldo_pendiente_cents,
            ],
            'aplicaciones' => $aplicaciones,
        ]);
    }
}

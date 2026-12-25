<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Http\Controllers\Controller;
use App\Models\Cliente;
use App\Models\CuentaReceptora;
use App\Models\Deuda;
use App\Models\VoucherPortal;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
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
                'pagada_at' => $deuda->pagada_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        $pendienteCents = (int) $deudas
            ->whereIn('estado', [DeudaEstado::Pendiente->value, DeudaEstado::ParcialmentePagada->value, DeudaEstado::EnVerificacion->value])
            ->sum('saldo_pendiente_cents');

        $vencidoCents = (int) $deudas
            ->where('vencida', true)
            ->sum('saldo_pendiente_cents');

        $pagadoCents = (int) $deudas
            ->where('estado', DeudaEstado::Pagada->value)
            ->sum('monto_cents');

        $cuentasPago = CuentaReceptora::withoutGlobalScope('empresa')
            ->where('empresa_id', $cliente->empresa_id)
            ->where('activo', true)
            ->orderBy('proveedor')
            ->get(['id', 'nombre', 'proveedor', 'identificador', 'titular_alias_propio'])
            ->map(fn (CuentaReceptora $c): array => [
                'id' => $c->id,
                'nombre' => $c->nombre,
                'proveedor' => $c->proveedor,
                'identificador' => $c->identificador,
                'titular' => $c->titular_alias_propio,
            ]);

        $vouchers = VoucherPortal::withoutGlobalScope('empresa')
            ->with('deuda:id,concepto')
            ->where('empresa_id', $cliente->empresa_id)
            ->where('cliente_id', $cliente->id)
            ->orderByDesc('created_at')
            ->limit(15)
            ->get()
            ->map(fn (VoucherPortal $v): array => [
                'id' => $v->id,
                'deuda_concepto' => $v->deuda?->concepto ?? 'Abono general',
                'canal' => $v->canal,
                'numero_operacion' => $v->numero_operacion,
                'monto_cents' => $v->monto_cents,
                'estado' => $v->estado,
                'motivo_rechazo' => $v->motivo_rechazo,
                'created_at' => $v->created_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        return Inertia::render('Portal/Show', [
            'token' => $token,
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
            'vencidoCents' => $vencidoCents,
            'pagadoCents' => $pagadoCents,
            'deudas' => $deudas->values(),
            'cuentasPago' => $cuentasPago->values(),
            'vouchers' => $vouchers->values(),
        ]);
    }

    public function storeVoucher(Request $request, string $token): RedirectResponse
    {
        $cliente = Cliente::withoutGlobalScope('empresa')
            ->where('portal_token', $token)
            ->where('activo', true)
            ->firstOrFail();

        $validated = $request->validate([
            'deuda_id' => ['nullable', 'uuid'],
            'canal' => ['required', 'in:yape,plin,bcp,bbva,interbank,scotiabank,otro'],
            'numero_operacion' => ['required', 'string', 'max:60'],
            'monto_soles' => ['required', 'string'],
            'notas' => ['nullable', 'string', 'max:300'],
            'archivo' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:4096'],
        ]);

        $montoCents = MoneyParser::solesToCents($validated['monto_soles']);
        if ($montoCents <= 0) {
            return back()->withErrors(['monto_soles' => 'El monto debe ser mayor a cero.']);
        }

        $archivoPath = null;
        if ($request->hasFile('archivo')) {
            $archivoPath = $request->file('archivo')->store('vouchers', 'public');
        }

        VoucherPortal::withoutGlobalScope('empresa')->create([
            'empresa_id' => $cliente->empresa_id,
            'cliente_id' => $cliente->id,
            'deuda_id' => ($validated['deuda_id'] ?? null) ?: null,
            'canal' => $validated['canal'],
            'numero_operacion' => trim($validated['numero_operacion']),
            'monto_cents' => $montoCents,
            'archivo_path' => $archivoPath,
            'estado' => 'pendiente',
            'notas' => ($validated['notas'] ?? null) ?: null,
        ]);

        return back()->with('success', 'Comprobante enviado correctamente. Nuestro equipo lo verificará en breve.');
    }
}

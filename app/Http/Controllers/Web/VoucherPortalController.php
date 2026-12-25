<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Http\Controllers\Controller;
use App\Models\AuditoriaEvento;
use App\Models\Cliente;
use App\Models\Deuda;
use App\Models\PromesaPago;
use App\Models\VoucherPortal;
use App\Services\Notifications\PaymentAlertService;
use App\Support\MoneyParser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class VoucherPortalController extends Controller
{
    public function __construct(
        private readonly PaymentAlertService $alertService,
    ) {}

    public function index(Request $request): Response
    {
        $estado = $request->string('estado')->toString() ?: 'pendiente';

        $query = VoucherPortal::query()
            ->with(['cliente:id,nombre_completo,documento,telefono', 'deuda:id,concepto,monto_cents,saldo_pendiente_cents,estado', 'revisor:id,name']);

        if ($estado !== 'todos') {
            $query->where('estado', $estado);
        }

        $vouchers = $query
            ->orderByDesc('created_at')
            ->paginate(20)
            ->withQueryString()
            ->through(fn (VoucherPortal $v): array => [
                'id' => $v->id,
                'cliente_id' => $v->cliente_id,
                'cliente_nombre' => $v->cliente?->nombre_completo ?? 'Cliente',
                'cliente_documento' => $v->cliente?->documento,
                'deuda_id' => $v->deuda_id,
                'deuda_concepto' => $v->deuda?->concepto ?? 'Abono general',
                'deuda_saldo_cents' => (int) ($v->deuda?->saldo_pendiente_cents ?? 0),
                'canal' => $v->canal,
                'numero_operacion' => $v->numero_operacion,
                'monto_cents' => $v->monto_cents,
                'archivo_url' => $v->archivo_path ? Storage::disk('public')->url($v->archivo_path) : null,
                'estado' => $v->estado,
                'notas' => $v->notas,
                'motivo_rechazo' => $v->motivo_rechazo,
                'revisor_nombre' => $v->revisor?->name,
                'created_at' => $v->created_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        $counts = [
            'pendientes' => VoucherPortal::query()->where('estado', 'pendiente')->count(),
            'aprobados' => VoucherPortal::query()->where('estado', 'aprobado')->count(),
            'rechazados' => VoucherPortal::query()->where('estado', 'rechazado')->count(),
            'monto_pendiente_cents' => (int) VoucherPortal::query()->where('estado', 'pendiente')->sum('monto_cents'),
        ];

        return Inertia::render('Revision/Vouchers', [
            'vouchers' => $vouchers,
            'counts' => $counts,
            'filters' => [
                'estado' => $estado,
            ],
        ]);
    }

    public function aprobar(Request $request, VoucherPortal $voucher): RedirectResponse
    {
        if ($voucher->estado !== 'pendiente') {
            return back()->with('error', 'Este comprobante ya fue revisado.');
        }

        $empresaId = (string) $request->user()->empresa_id;
        $userId = (string) $request->user()->id;
        $clienteNombre = 'Cliente';
        $conceptoResumen = 'Voucher aprobado';

        DB::transaction(function () use ($voucher, $empresaId, $userId, &$clienteNombre, &$conceptoResumen): void {
            $locked = VoucherPortal::query()->lockForUpdate()->findOrFail($voucher->id);
            $cliente = Cliente::query()->lockForUpdate()->findOrFail($locked->cliente_id);
            $clienteNombre = $cliente->nombre_completo;

            $restante = (int) $locked->monto_cents;
            $targetDeuda = $locked->deuda_id
                ? Deuda::query()->lockForUpdate()->find($locked->deuda_id)
                : Deuda::query()
                    ->lockForUpdate()
                    ->where('cliente_id', $cliente->id)
                    ->whereIn('estado', [DeudaEstado::Pendiente->value, DeudaEstado::ParcialmentePagada->value])
                    ->orderBy('vencimiento')
                    ->first();

            if ($targetDeuda !== null && in_array($targetDeuda->estado, [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada, DeudaEstado::EnVerificacion], true)) {
                $saldo = $targetDeuda->saldo_pendiente_cents > 0 ? $targetDeuda->saldo_pendiente_cents : $targetDeuda->monto_cents;
                $aplicado = min($restante, $saldo);
                $nuevoPagado = $targetDeuda->monto_pagado_cents + $aplicado;
                $nuevoSaldo = max(0, $targetDeuda->monto_cents - $nuevoPagado);

                $targetDeuda->forceFill([
                    'monto_pagado_cents' => $nuevoPagado,
                    'saldo_pendiente_cents' => $nuevoSaldo,
                    'estado' => $nuevoSaldo === 0 ? DeudaEstado::Pagada : DeudaEstado::ParcialmentePagada,
                    'pagada_at' => $nuevoSaldo === 0 ? now() : null,
                ])->save();

                if ($nuevoSaldo === 0) {
                    PromesaPago::query()
                        ->where('deuda_id', $targetDeuda->id)
                        ->where('estado', 'vigente')
                        ->update(['estado' => 'cumplida', 'cumplida_at' => now()]);
                }

                $restante -= $aplicado;
                $conceptoResumen = $targetDeuda->concepto;
            }

            if ($restante > 0) {
                $cliente->increment('saldo_favor_cents', $restante);
            }

            $locked->forceFill([
                'estado' => 'aprobado',
                'revisado_por' => $userId,
                'revisado_at' => now(),
                'motivo_rechazo' => null,
            ])->save();

            AuditoriaEvento::query()->create([
                'empresa_id' => $empresaId,
                'usuario_id' => $userId,
                'evento' => 'voucher.aprobado',
                'entidad_tipo' => 'voucher_portal',
                'entidad_id' => $locked->id,
                'ip_address' => request()->ip(),
                'metadata' => [
                    'monto_cents' => $locked->monto_cents,
                    'canal' => $locked->canal,
                    'numero_operacion' => $locked->numero_operacion,
                ],
                'created_at' => now(),
            ]);
        });

        $this->alertService->notifyPaymentEvent($empresaId, 'pago.manual', [
            'cliente' => $clienteNombre,
            'monto' => MoneyParser::formatCents($voucher->monto_cents),
            'canal' => ucfirst($voucher->canal).' (Voucher portal)',
            'concepto' => $conceptoResumen,
        ]);

        return back()->with('success', 'Comprobante aprobado y aplicado a la cartera del cliente.');
    }

    public function rechazar(Request $request, VoucherPortal $voucher): RedirectResponse
    {
        if ($voucher->estado !== 'pendiente') {
            return back()->with('error', 'Este comprobante ya fue revisado.');
        }

        $validated = $request->validate([
            'motivo_rechazo' => ['required', 'string', 'max:220'],
        ]);

        $voucher->update([
            'estado' => 'rechazado',
            'revisado_por' => (string) $request->user()->id,
            'revisado_at' => now(),
            'motivo_rechazo' => trim($validated['motivo_rechazo']),
        ]);

        AuditoriaEvento::query()->create([
            'empresa_id' => (string) $request->user()->empresa_id,
            'usuario_id' => (string) $request->user()->id,
            'evento' => 'voucher.rechazado',
            'entidad_tipo' => 'voucher_portal',
            'entidad_id' => $voucher->id,
            'ip_address' => $request->ip(),
            'metadata' => ['motivo_rechazo' => $validated['motivo_rechazo']],
            'created_at' => now(),
        ]);

        return back()->with('success', 'Comprobante rechazado correctamente.');
    }
}

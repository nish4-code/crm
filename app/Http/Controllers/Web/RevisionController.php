<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Enums\PagoEstado;
use App\Http\Controllers\Controller;
use App\Http\Requests\Web\AsignarPagoRequest;
use App\Http\Requests\Web\IgnorarPagoRequest;
use App\Models\Deuda;
use App\Models\PagoRecibido;
use App\Services\Reconciliation\ReviewActionService;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class RevisionController extends Controller
{
    public function __construct(
        private readonly ReviewActionService $reviewActionService,
    ) {}

    public function index(): Response
    {
        $startOfToday = CarbonImmutable::now('America/Lima')->startOfDay();

        $pendientes = PagoRecibido::query()
            ->with([
                'cuentaReceptora:id,nombre,proveedor',
                'deudasEmpatadas.cliente:id,nombre_completo,documento',
            ])
            ->where('estado', PagoEstado::EnRevision)
            ->orderByDesc('fecha_pago')
            ->get()
            ->map(fn (PagoRecibido $pago): array => [
                'id' => $pago->id,
                'pagador_raw' => $pago->pagador_raw,
                'pagador_normalizado' => $pago->pagador_normalizado,
                'monto_cents' => $pago->monto_cents,
                'codigo_seguridad' => $pago->codigo_seguridad,
                'fecha_pago' => $pago->fecha_pago->setTimezone('America/Lima')->toIso8601String(),
                'estado' => $pago->estado->value,
                'motivo_revision' => $pago->motivo_revision?->value,
                'cuenta_nombre' => $pago->cuentaReceptora?->nombre ?? 'Sin cuenta',
                'proveedor' => $pago->proveedor,
                'deudas_empatadas' => $pago->deudasEmpatadas->map(fn (Deuda $deuda): array => [
                    'id' => $deuda->id,
                    'concepto' => $deuda->concepto,
                    'monto_cents' => $deuda->monto_cents,
                    'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                    'cliente_id' => $deuda->cliente_id,
                    'cliente_nombre' => $deuda->cliente?->nombre_completo ?? 'Sin cliente',
                    'cliente_documento' => $deuda->cliente?->documento,
                ])->values(),
            ]);

        $resueltosHoy = PagoRecibido::query()
            ->with([
                'cuentaReceptora:id,nombre',
                'deuda.cliente:id,nombre_completo',
                'resueltoPor:id,name',
            ])
            ->whereIn('estado', [PagoEstado::Asignado, PagoEstado::AutoConciliado, PagoEstado::Ignorado])
            ->where('resuelto_at', '>=', $startOfToday)
            ->orderByDesc('resuelto_at')
            ->get()
            ->map(fn (PagoRecibido $pago): array => [
                'id' => $pago->id,
                'pagador_raw' => $pago->pagador_raw,
                'monto_cents' => $pago->monto_cents,
                'fecha_pago' => $pago->fecha_pago->setTimezone('America/Lima')->toIso8601String(),
                'resuelto_at' => $pago->resuelto_at?->setTimezone('America/Lima')->toIso8601String(),
                'estado' => $pago->estado->value,
                'motivo_revision' => $pago->motivo_revision?->value,
                'cuenta_nombre' => $pago->cuentaReceptora?->nombre ?? 'Sin cuenta',
                'proveedor' => $pago->proveedor,
                'deuda_concepto' => $pago->deuda?->concepto,
                'cliente_nombre' => $pago->deuda?->cliente?->nombre_completo,
                'resuelto_por' => $pago->resueltoPor?->name ?? 'Automatico',
            ]);

        $deudasDisponibles = Deuda::query()
            ->with('cliente:id,nombre_completo,documento')
            ->whereIn('estado', [DeudaEstado::Pendiente, DeudaEstado::EnVerificacion])
            ->orderBy('vencimiento')
            ->get()
            ->map(fn (Deuda $deuda): array => [
                'id' => $deuda->id,
                'concepto' => $deuda->concepto,
                'monto_cents' => $deuda->monto_cents,
                'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                'estado' => $deuda->estado->value,
                'cliente_id' => $deuda->cliente_id,
                'cliente_nombre' => $deuda->cliente?->nombre_completo ?? 'Sin cliente',
                'cliente_documento' => $deuda->cliente?->documento,
            ]);

        return Inertia::render('Revision/Index', [
            'pendientes' => $pendientes,
            'resueltosHoy' => $resueltosHoy,
            'deudasDisponibles' => $deudasDisponibles,
        ]);
    }

    public function asignar(AsignarPagoRequest $request, PagoRecibido $pago): RedirectResponse
    {
        $validated = $request->validated();

        $this->reviewActionService->asignarPago(
            pagoId: $pago->id,
            deudaId: (int) $validated['deuda_id'],
            userId: (int) $request->user()->id,
            guardarAlias: (bool) ($validated['guardar_alias'] ?? true),
        );

        return back()
            ->with('success', 'Pago asignado correctamente.')
            ->with('undo_pago_id', $pago->id);
    }

    public function ignorar(IgnorarPagoRequest $request, PagoRecibido $pago): RedirectResponse
    {
        $this->reviewActionService->ignorarPago(
            pagoId: $pago->id,
            userId: (int) $request->user()->id,
            motivo: $request->validated('motivo'),
        );

        return back()
            ->with('success', 'Pago marcado como ignorado.')
            ->with('undo_pago_id', $pago->id);
    }

    public function deshacer(Request $request, PagoRecibido $pago): RedirectResponse
    {
        $this->reviewActionService->deshacerPago(
            pagoId: $pago->id,
            userId: (int) $request->user()->id,
            motivo: $request->string('motivo')->toString() ?: null,
        );

        return back()->with('success', 'Accion revertida. El pago volvio a revision.');
    }
}

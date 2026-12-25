<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Enums\PagoEstado;
use App\Http\Controllers\Controller;
use App\Http\Requests\Web\AsignarPagoRequest;
use App\Http\Requests\Web\IgnorarPagoRequest;
use App\Models\CuentaReceptora;
use App\Models\Deuda;
use App\Models\PagoRecibido;
use App\Services\Imports\BankStatementImportService;
use App\Services\Reconciliation\CandidateScoringService;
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
        private readonly CandidateScoringService $scoringService,
        private readonly BankStatementImportService $statementService,
    ) {}

    public function index(): Response
    {
        $tz = 'America/Lima';
        $startOfToday = CarbonImmutable::now($tz)->startOfDay();
        $openDeudasForScoring = $this->scoringService->loadOpenDeudasForScoring();

        $pendientes = PagoRecibido::query()
            ->with([
                'cuentaReceptora:id,nombre,proveedor',
                'deudasEmpatadas.cliente:id,nombre_completo,documento',
            ])
            ->where('estado', PagoEstado::EnRevision)
            ->orderByDesc('fecha_pago')
            ->orderByDesc('id')
            ->paginate(15, ['*'], 'pendientes_page')
            ->withQueryString()
            ->through(fn (PagoRecibido $pago): array => [
                'id' => $pago->id,
                'pagador_raw' => $pago->pagador_raw,
                'pagador_normalizado' => $pago->pagador_normalizado,
                'monto_cents' => $pago->monto_cents,
                'codigo_seguridad' => $pago->codigo_seguridad,
                'fecha_pago' => $pago->fecha_pago->setTimezone($tz)->toIso8601String(),
                'estado' => $pago->estado->value,
                'motivo_revision' => $pago->motivo_revision?->value,
                'cuenta_nombre' => $pago->cuentaReceptora?->nombre ?? 'Sin cuenta',
                'proveedor' => $pago->proveedor,
                'deudas_empatadas' => $pago->deudasEmpatadas->map(fn (Deuda $deuda): array => [
                    'id' => $deuda->id,
                    'concepto' => $deuda->concepto,
                    'monto_cents' => $deuda->monto_cents,
                    'saldo_pendiente_cents' => $deuda->saldo_pendiente_cents,
                    'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                    'cliente_id' => $deuda->cliente_id,
                    'cliente_nombre' => $deuda->cliente?->nombre_completo ?? 'Sin cliente',
                    'cliente_documento' => $deuda->cliente?->documento,
                ])->values(),
                'sugerencias' => $this->scoringService->suggestForPayment($pago, $openDeudasForScoring),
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
            ->orderByDesc('id')
            ->paginate(20, ['*'], 'resueltos_page')
            ->withQueryString()
            ->through(fn (PagoRecibido $pago): array => [
                'id' => $pago->id,
                'pagador_raw' => $pago->pagador_raw,
                'monto_cents' => $pago->monto_cents,
                'fecha_pago' => $pago->fecha_pago->setTimezone($tz)->toIso8601String(),
                'resuelto_at' => $pago->resuelto_at?->setTimezone($tz)->toIso8601String(),
                'estado' => $pago->estado->value,
                'motivo_revision' => $pago->motivo_revision?->value,
                'cuenta_nombre' => $pago->cuentaReceptora?->nombre ?? 'Sin cuenta',
                'proveedor' => $pago->proveedor,
                'deuda_concepto' => $pago->deuda?->concepto,
                'cliente_nombre' => $pago->deuda?->cliente?->nombre_completo,
                'resuelto_por' => $pago->resueltoPor?->name ?? 'Automático',
            ]);

        $deudasIniciales = Deuda::query()
            ->with('cliente:id,nombre_completo,documento')
            ->whereIn('estado', [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada, DeudaEstado::EnVerificacion])
            ->orderBy('vencimiento')
            ->limit(25)
            ->get()
            ->map(fn (Deuda $deuda): array => [
                'id' => $deuda->id,
                'concepto' => $deuda->concepto,
                'monto_cents' => $deuda->monto_cents,
                'saldo_pendiente_cents' => $deuda->saldo_pendiente_cents,
                'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                'estado' => $deuda->estado->value,
                'cliente_id' => $deuda->cliente_id,
                'cliente_nombre' => $deuda->cliente?->nombre_completo ?? 'Sin cliente',
                'cliente_documento' => $deuda->cliente?->documento,
            ]);

        return Inertia::render('Revision/Index', [
            'pendientes' => $pendientes,
            'resueltosHoy' => $resueltosHoy,
            'deudasIniciales' => $deudasIniciales,
        ]);
    }

    public function asignar(AsignarPagoRequest $request, PagoRecibido $pago): RedirectResponse
    {
        $validated = $request->validated();

        $this->reviewActionService->asignarPago(
            pagoId: (string) $pago->id,
            deudaId: (string) $validated['deuda_id'],
            userId: (string) $request->user()->id,
            guardarAlias: (bool) ($validated['guardar_alias'] ?? true),
        );

        return back()
            ->with('success', 'Pago asignado correctamente.')
            ->with('undo_pago_id', $pago->id);
    }

    public function aplicarMultiple(Request $request, PagoRecibido $pago): RedirectResponse
    {
        $validated = $request->validate([
            'aplicaciones' => ['required', 'array', 'min:1'],
            'aplicaciones.*.deuda_id' => ['required', 'uuid'],
            'aplicaciones.*.monto_cents' => ['required', 'integer', 'min:1'],
            'guardar_alias' => ['sometimes', 'boolean'],
            'enviar_excedente_saldo_favor' => ['sometimes', 'boolean'],
        ]);

        $this->reviewActionService->aplicarPagoMultiple(
            pagoId: (string) $pago->id,
            aplicaciones: $validated['aplicaciones'],
            userId: (string) $request->user()->id,
            guardarAlias: (bool) ($validated['guardar_alias'] ?? true),
            enviarExcedenteASaldoFavor: (bool) ($validated['enviar_excedente_saldo_favor'] ?? true),
        );

        return back()
            ->with('success', 'Distribución de pago aplicada correctamente.')
            ->with('undo_pago_id', $pago->id);
    }

    public function ignorar(IgnorarPagoRequest $request, PagoRecibido $pago): RedirectResponse
    {
        $this->reviewActionService->ignorarPago(
            pagoId: (string) $pago->id,
            userId: (string) $request->user()->id,
            motivo: $request->validated('motivo'),
        );

        return back()
            ->with('success', 'Pago marcado como ignorado.')
            ->with('undo_pago_id', $pago->id);
    }

    public function deshacer(Request $request, PagoRecibido $pago): RedirectResponse
    {
        $this->reviewActionService->deshacerPago(
            pagoId: (string) $pago->id,
            userId: (string) $request->user()->id,
            motivo: $request->string('motivo')->toString() ?: null,
        );

        return back()->with('success', 'Acción revertida. El pago volvió a revisión.');
    }

    public function importarExtracto(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'cuenta_receptora_id' => ['required', 'uuid'],
            'archivo' => ['required', 'file', 'mimes:xlsx,xls,csv,txt', 'max:5120'],
        ]);

        $cuenta = CuentaReceptora::query()->findOrFail((string) $validated['cuenta_receptora_id']);
        $res = $this->statementService->import($request->file('archivo'), $cuenta);

        return back()->with(
            'success',
            "Extracto procesado: {$res['procesados']} movimientos ({$res['auto_conciliados']} auto-conciliados, {$res['en_revision']} a revisión, {$res['duplicados']} duplicados)."
        );
    }
}

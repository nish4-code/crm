<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Http\Controllers\Controller;
use App\Http\Requests\Web\StoreDeudaRequest;
use App\Models\AuditoriaEvento;
use App\Models\Cliente;
use App\Models\Deuda;
use App\Models\DeudaAjuste;
use App\Models\NotificacionCobranza;
use App\Models\PagoAplicacion;
use App\Models\PromesaPago;
use App\Services\Collections\CollectionNotificationService;
use App\Services\Imports\ExcelImportService;
use App\Services\Notifications\PaymentAlertService;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DeudaController extends Controller
{
    public function __construct(
        private readonly ExcelImportService $excelImportService,
        private readonly CollectionNotificationService $notificationService,
        private readonly PaymentAlertService $alertService,
    ) {}

    public function index(Request $request): Response
    {
        $estado = $request->string('estado')->toString() ?: 'todas';
        $search = trim($request->string('q')->toString());
        $today = CarbonImmutable::now('America/Lima')->format('Y-m-d');

        $query = Deuda::query()->with('cliente:id,nombre_completo,documento,telefono,saldo_favor_cents');

        if ($estado === 'pendientes') {
            $query->whereIn('estado', [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada]);
        } elseif ($estado === 'parciales') {
            $query->where('estado', DeudaEstado::ParcialmentePagada);
        } elseif ($estado === 'en_verificacion') {
            $query->where('estado', DeudaEstado::EnVerificacion);
        } elseif ($estado === 'pagadas') {
            $query->where('estado', DeudaEstado::Pagada);
        } elseif ($estado === 'anuladas') {
            $query->where('estado', DeudaEstado::Anulada);
        } elseif ($estado === 'vencidas') {
            $query->whereIn('estado', [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada, DeudaEstado::EnVerificacion])
                ->whereDate('vencimiento', '<', $today);
        }

        if ($search !== '') {
            $like = '%'.$search.'%';
            $query->where(function ($nested) use ($like): void {
                $nested->where('concepto', 'like', $like)
                    ->orWhereHas('cliente', function ($clienteQuery) use ($like): void {
                        $clienteQuery->where('nombre_completo', 'like', $like)
                            ->orWhere('documento', 'like', $like);
                    });
            });
        }

        $filtradoAgg = (clone $query)
            ->selectRaw('count(*) as filtrado_count, coalesce(sum(monto_cents), 0) as filtrado_cents')
            ->first();

        $deudas = $query
            ->orderBy('vencimiento')
            ->orderByDesc('id')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (Deuda $deuda): array => [
                'id' => $deuda->id,
                'concepto' => $deuda->concepto,
                'monto_cents' => $deuda->monto_cents,
                'monto_pagado_cents' => $deuda->monto_pagado_cents,
                'saldo_pendiente_cents' => $deuda->saldo_pendiente_cents,
                'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                'vencida' => in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada, DeudaEstado::EnVerificacion], true)
                    && $deuda->vencimiento->format('Y-m-d') < $today,
                'estado' => $deuda->estado->value,
                'pagada_at' => $deuda->pagada_at?->setTimezone('America/Lima')->toIso8601String(),
                'cliente_id' => $deuda->cliente_id,
                'cliente_nombre' => $deuda->cliente?->nombre_completo ?? 'Sin cliente',
                'cliente_documento' => $deuda->cliente?->documento,
                'cliente_telefono' => $deuda->cliente?->telefono,
                'cliente_saldo_favor_cents' => (int) ($deuda->cliente?->saldo_favor_cents ?? 0),
            ]);

        $clientes = Cliente::query()
            ->where('activo', true)
            ->orderBy('nombre_completo')
            ->limit(25)
            ->get(['id', 'nombre_completo', 'documento']);

        $pendiente = DeudaEstado::Pendiente->value;
        $parcial = DeudaEstado::ParcialmentePagada->value;
        $enVerificacion = DeudaEstado::EnVerificacion->value;
        $pagada = DeudaEstado::Pagada->value;

        $globalAgg = Deuda::query()
            ->selectRaw(
                'coalesce(sum(case when estado in (?, ?, ?) then saldo_pendiente_cents else 0 end), 0) as pendiente_cents,
                coalesce(sum(case when estado in (?, ?, ?) and vencimiento < ? then saldo_pendiente_cents else 0 end), 0) as vencido_cents,
                coalesce(sum(case when estado = ? then monto_cents else 0 end), 0) as pagado_cents',
                [$pendiente, $parcial, $enVerificacion, $pendiente, $parcial, $enVerificacion, $today, $pagada]
            )
            ->first();

        $resumen = [
            'pendiente_cents' => (int) ($globalAgg->pendiente_cents ?? 0),
            'vencido_cents' => (int) ($globalAgg->vencido_cents ?? 0),
            'pagado_cents' => (int) ($globalAgg->pagado_cents ?? 0),
            'filtrado_cents' => (int) ($filtradoAgg->filtrado_cents ?? 0),
            'filtrado_count' => (int) ($filtradoAgg->filtrado_count ?? 0),
        ];

        return Inertia::render('Deudas/Index', [
            'deudas' => $deudas,
            'clientes' => $clientes,
            'resumen' => $resumen,
            'filters' => [
                'estado' => $estado,
                'q' => $search,
            ],
        ]);
    }

    public function show(Request $request, Deuda $deuda): Response
    {
        $tz = 'America/Lima';
        $today = CarbonImmutable::now($tz)->format('Y-m-d');
        $deuda->load(['cliente', 'suscripcion.plan']);

        $aplicaciones = PagoAplicacion::query()
            ->with(['pagoRecibido:id,pagador_raw,proveedor,fecha_pago', 'usuario:id,name'])
            ->where('deuda_id', $deuda->id)
            ->orderByDesc('id')
            ->get()
            ->map(fn (PagoAplicacion $ap): array => [
                'id' => $ap->id,
                'monto_aplicado_cents' => $ap->monto_aplicado_cents,
                'tipo' => $ap->tipo,
                'notas' => $ap->notas,
                'pagador' => $ap->pagoRecibido?->pagador_raw ?? 'Pago manual',
                'proveedor' => $ap->pagoRecibido?->proveedor ?? 'caja',
                'usuario' => $ap->usuario?->name ?? 'Automático',
                'created_at' => $ap->created_at?->setTimezone($tz)->format('Y-m-d H:i'),
            ]);

        $auditoria = AuditoriaEvento::query()
            ->with('usuario:id,name')
            ->where('entidad_tipo', Deuda::class)
            ->where('entidad_id', $deuda->id)
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(fn (AuditoriaEvento $ev): array => [
                'id' => $ev->id,
                'evento' => $ev->evento,
                'usuario' => $ev->usuario?->name ?? 'Sistema',
                'metadata' => $ev->metadata,
                'created_at' => $ev->created_at?->setTimezone($tz)->format('Y-m-d H:i'),
            ]);

        $notificaciones = NotificacionCobranza::query()
            ->where('deuda_id', $deuda->id)
            ->orderByDesc('id')
            ->limit(15)
            ->get()
            ->map(fn (NotificacionCobranza $n): array => [
                'id' => $n->id,
                'canal' => $n->canal,
                'destino' => $n->destino,
                'mensaje' => $n->mensaje,
                'estado' => $n->estado,
                'enviada_at' => $n->enviada_at?->setTimezone($tz)->format('Y-m-d H:i'),
            ]);

        $isOpen = in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada, DeudaEstado::EnVerificacion], true);

        $ajustes = DeudaAjuste::query()
            ->with('usuario:id,name')
            ->where('deuda_id', $deuda->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (DeudaAjuste $a): array => [
                'id' => $a->id,
                'tipo' => $a->tipo,
                'monto_cents' => $a->monto_cents,
                'motivo' => $a->motivo,
                'usuario' => $a->usuario?->name ?? 'Sistema',
                'created_at' => $a->created_at?->setTimezone($tz)->format('Y-m-d H:i'),
            ]);

        $promesas = PromesaPago::query()
            ->with('usuario:id,name')
            ->where('deuda_id', $deuda->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (PromesaPago $p): array => [
                'id' => $p->id,
                'monto_prometido_cents' => $p->monto_prometido_cents,
                'fecha_limite' => $p->fecha_limite->format('Y-m-d'),
                'estado' => $p->estado,
                'notas' => $p->notas,
                'usuario' => $p->usuario?->name ?? 'Sistema',
            ]);

        return Inertia::render('Deudas/Show', [
            'deuda' => [
                'id' => $deuda->id,
                'concepto' => $deuda->concepto,
                'monto_cents' => $deuda->monto_cents,
                'monto_pagado_cents' => $deuda->monto_pagado_cents,
                'saldo_pendiente_cents' => $deuda->saldo_pendiente_cents,
                'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                'vencida' => $isOpen && $deuda->vencimiento->format('Y-m-d') < $today,
                'estado' => $deuda->estado->value,
                'pagada_at' => $deuda->pagada_at?->setTimezone($tz)->format('Y-m-d H:i'),
                'plan_nombre' => $deuda->suscripcion?->plan?->nombre,
            ],
            'cliente' => [
                'id' => $deuda->cliente->id,
                'nombre_completo' => $deuda->cliente->nombre_completo,
                'documento' => $deuda->cliente->documento,
                'telefono' => $deuda->cliente->telefono,
                'saldo_favor_cents' => (int) ($deuda->cliente->saldo_favor_cents ?? 0),
                'portal_url' => $deuda->cliente->portal_token
                    ? $request->getSchemeAndHttpHost().'/portal/'.$deuda->cliente->portal_token
                    : null,
            ],
            'aplicaciones' => $aplicaciones,
            'auditoria' => $auditoria,
            'notificaciones' => $notificaciones,
            'ajustes' => $ajustes,
            'promesas' => $promesas,
        ]);
    }

    public function update(Request $request, Deuda $deuda): RedirectResponse
    {
        $validated = $request->validate([
            'concepto' => ['required', 'string', 'max:180'],
            'vencimiento' => ['required', 'date'],
        ]);

        $deuda->update($validated);

        return back()->with('success', 'Datos de la deuda actualizados.');
    }

    public function store(StoreDeudaRequest $request): RedirectResponse
    {
        $validated = $request->validated();
        $cliente = Cliente::query()->findOrFail((string) $validated['cliente_id']);
        $montoCents = MoneyParser::solesToCents($validated['monto_soles']);

        if ($montoCents <= 0) {
            return back()->withErrors(['monto_soles' => 'El monto debe ser mayor a cero.']);
        }

        Deuda::query()->create([
            'empresa_id' => $cliente->empresa_id,
            'cliente_id' => $cliente->id,
            'concepto' => $validated['concepto'],
            'monto_cents' => $montoCents,
            'vencimiento' => $validated['vencimiento'],
            'estado' => DeudaEstado::Pendiente,
        ]);

        return back()->with('success', 'Deuda registrada correctamente.');
    }

    public function pagarManual(Request $request, Deuda $deuda): RedirectResponse
    {
        $validated = $request->validate([
            'monto_soles' => ['required', 'string'],
            'metodo' => ['required', 'in:efectivo,transferencia,yape_manual,plin_manual,saldo_favor'],
            'nota' => ['nullable', 'string', 'max:250'],
        ]);

        $montoCents = MoneyParser::solesToCents($validated['monto_soles']);

        if ($montoCents <= 0) {
            return back()->with('error', 'El monto a registrar debe ser mayor a cero.');
        }

        DB::transaction(function () use ($deuda, $montoCents, $validated, $request): void {
            $locked = Deuda::query()->lockForUpdate()->findOrFail($deuda->id);
            $saldo = $locked->saldo_pendiente_cents > 0 ? $locked->saldo_pendiente_cents : $locked->monto_cents;
            $aplicado = min($montoCents, $saldo);

            if ($validated['metodo'] === 'saldo_favor') {
                $cliente = Cliente::query()->lockForUpdate()->findOrFail($locked->cliente_id);
                $aplicado = min($aplicado, $cliente->saldo_favor_cents);
                if ($aplicado > 0) {
                    $cliente->decrement('saldo_favor_cents', $aplicado);
                }
            }

            if ($aplicado <= 0) {
                return;
            }

            $nuevoPagado = $locked->monto_pagado_cents + $aplicado;
            $nuevoSaldo = max(0, $locked->monto_cents - $nuevoPagado);
            $liquidada = $nuevoSaldo === 0;

            $locked->forceFill([
                'monto_pagado_cents' => $nuevoPagado,
                'saldo_pendiente_cents' => $nuevoSaldo,
                'estado' => $liquidada ? DeudaEstado::Pagada : DeudaEstado::ParcialmentePagada,
                'pagada_at' => $liquidada ? now() : null,
            ])->save();

            AuditoriaEvento::query()->create([
                'empresa_id' => $locked->empresa_id,
                'usuario_id' => $request->user()->id,
                'evento' => 'deuda.pago_manual',
                'entidad_tipo' => Deuda::class,
                'entidad_id' => $locked->id,
                'ip_address' => $request->ip(),
                'metadata' => [
                    'metodo' => $validated['metodo'],
                    'monto_cents' => $aplicado,
                    'nota' => $validated['nota'] ?? null,
                ],
                'created_at' => now(),
            ]);
        });

        $deuda->load('cliente');
        $this->alertService->notifyPaymentEvent($deuda->empresa_id, 'pago.manual', [
            'monto' => MoneyParser::formatCents($montoCents),
            'pagador' => $deuda->cliente?->nombre_completo ?? 'Cliente',
            'canal' => 'Caja manual ('.$validated['metodo'].')',
            'concepto' => $deuda->concepto,
        ]);

        return back()->with('success', 'Pago manual registrado correctamente.');
    }

    public function anular(Request $request, Deuda $deuda): RedirectResponse
    {
        if ($deuda->estado === DeudaEstado::Pagada) {
            return back()->with('error', 'No se puede anular una deuda ya pagada.');
        }

        $deuda->forceFill([
            'estado' => DeudaEstado::Anulada,
            'saldo_pendiente_cents' => 0,
        ])->save();

        AuditoriaEvento::query()->create([
            'empresa_id' => $deuda->empresa_id,
            'usuario_id' => $request->user()->id,
            'evento' => 'deuda.anulada',
            'entidad_tipo' => Deuda::class,
            'entidad_id' => $deuda->id,
            'ip_address' => $request->ip(),
            'metadata' => ['concepto' => $deuda->concepto],
            'created_at' => now(),
        ]);

        return back()->with('success', 'Deuda anulada correctamente.');
    }

    public function accionesMasivas(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'accion' => ['required', 'in:marcar_pagadas,anular,enviar_recordatorio'],
            'deuda_ids' => ['required', 'array', 'min:1'],
            'deuda_ids.*' => ['uuid'],
            'metodo' => ['nullable', 'in:efectivo,transferencia'],
        ]);

        $deudas = Deuda::query()
            ->with('cliente')
            ->whereIn('id', $validated['deuda_ids'])
            ->get();

        $procesadas = 0;

        DB::transaction(function () use ($deudas, $validated, $request, &$procesadas): void {
            foreach ($deudas as $deuda) {
                if ($validated['accion'] === 'marcar_pagadas') {
                    if (in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada, DeudaEstado::EnVerificacion], true)) {
                        $deuda->forceFill([
                            'estado' => DeudaEstado::Pagada,
                            'monto_pagado_cents' => $deuda->monto_cents,
                            'saldo_pendiente_cents' => 0,
                            'pagada_at' => now(),
                        ])->save();
                        $procesadas++;
                    }
                } elseif ($validated['accion'] === 'anular') {
                    if ($deuda->estado !== DeudaEstado::Pagada && $deuda->estado !== DeudaEstado::Anulada) {
                        $deuda->forceFill([
                            'estado' => DeudaEstado::Anulada,
                            'saldo_pendiente_cents' => 0,
                        ])->save();
                        $procesadas++;
                    }
                } elseif ($validated['accion'] === 'enviar_recordatorio' && $deuda->cliente !== null) {
                    $mensaje = $this->notificationService->renderTemplate(
                        'Hola {cliente}, te recordamos tu cuota "{concepto}" por {monto} con vencimiento {vencimiento}. Consulta tu portal: {portal_url}',
                        $deuda->cliente,
                        $deuda,
                        $request->getSchemeAndHttpHost()
                    );
                    $this->notificationService->dispatch(
                        cliente: $deuda->cliente,
                        deuda: $deuda,
                        canal: 'whatsapp',
                        mensaje: $mensaje,
                        userId: (string) $request->user()->id
                    );
                    $procesadas++;
                }
            }
        });

        $etiqueta = match ($validated['accion']) {
            'marcar_pagadas' => "{$procesadas} deudas marcadas como pagadas.",
            'anular' => "{$procesadas} deudas anuladas.",
            default => "{$procesadas} recordatorios registrados y enviados.",
        };

        return back()->with('success', $etiqueta);
    }

    public function downloadTemplate(): StreamedResponse
    {
        return $this->excelImportService->generateDeudasTemplate();
    }

    public function import(Request $request): RedirectResponse
    {
        $request->validate([
            'archivo' => ['required', 'file', 'mimes:xlsx,xls,csv,txt', 'max:5120'],
            'crear_clientes_faltantes' => ['sometimes', 'boolean'],
        ]);

        $summary = $this->excelImportService->importDeudas(
            file: $request->file('archivo'),
            empresaId: (string) $request->user()->empresa_id,
            crearClientesFaltantes: $request->boolean('crear_clientes_faltantes', true),
        );

        $totalFormatted = MoneyParser::formatCents($summary['monto_total_cents']);
        $message = "Importación completada: {$summary['creadas']} deudas cargadas por {$totalFormatted}.";

        return back()
            ->with('success', $message)
            ->with('import_summary', $summary);
    }
}

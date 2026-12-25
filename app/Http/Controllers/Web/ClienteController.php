<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Http\Controllers\Controller;
use App\Http\Requests\Web\StoreClienteRequest;
use App\Models\Cliente;
use App\Models\ClienteAlias;
use App\Models\Deuda;
use App\Models\GestionCobranza;
use App\Models\NotificacionCobranza;
use App\Models\TicketSoporte;
use App\Services\Imports\ExcelImportService;
use App\Services\Reconciliation\AliasNormalizer;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ClienteController extends Controller
{
    public function __construct(
        private readonly AliasNormalizer $normalizer,
        private readonly ExcelImportService $excelImportService,
    ) {}

    public function index(Request $request): Response
    {
        $search = trim($request->string('q')->toString());
        $normalizedSearch = $this->normalizer->normalize($search);

        $openStates = [DeudaEstado::Pendiente->value, DeudaEstado::ParcialmentePagada->value, DeudaEstado::EnVerificacion->value];
        $paidState = DeudaEstado::Pagada->value;
        $portalBase = $request->getSchemeAndHttpHost();

        $clientes = Cliente::query()
            ->with([
                'aliases:id,cliente_id,alias_original,alias_normalizado,origen',
                'deudas' => fn ($query) => $query->orderByDesc('vencimiento')->limit(25),
                'suscripciones.plan:id,nombre,monto_cents,periodicidad',
            ])
            ->withCount([
                'deudas as pendientes_count' => fn ($query) => $query->whereIn('estado', $openStates),
                'deudas as vencidas_count' => fn ($query) => $query
                    ->whereIn('estado', $openStates)
                    ->whereDate('vencimiento', '<', now('America/Lima')->toDateString()),
                'deudas as pagadas_count' => fn ($query) => $query->where('estado', $paidState),
                'suscripciones as suscripciones_activas_count' => fn ($query) => $query->where('estado', 'activa'),
            ])
            ->withSum(
                ['deudas as pendientes_cents' => fn ($query) => $query->whereIn('estado', $openStates)],
                'saldo_pendiente_cents'
            )
            ->withSum(
                ['deudas as pagadas_cents' => fn ($query) => $query->where('estado', $paidState)],
                'monto_cents'
            )
            ->when($search !== '', function ($query) use ($search, $normalizedSearch): void {
                $like = '%'.$search.'%';
                $normalizedLike = '%'.($normalizedSearch ?? strtolower($search)).'%';

                $query->where(function ($nested) use ($like, $normalizedLike): void {
                    $nested->where('nombre_completo', 'like', $like)
                        ->orWhere('documento', 'like', $like)
                        ->orWhereHas('aliases', function ($aliasQuery) use ($normalizedLike): void {
                            $aliasQuery->where('alias_normalizado', 'like', $normalizedLike);
                        });
                });
            })
            ->orderBy('nombre_completo')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (Cliente $cliente): array => [
                'id' => $cliente->id,
                'nombre_completo' => $cliente->nombre_completo,
                'documento' => $cliente->documento,
                'telefono' => $cliente->telefono,
                'notas' => $cliente->notas,
                'activo' => $cliente->activo,
                'saldo_favor_cents' => (int) ($cliente->saldo_favor_cents ?? 0),
                'portal_url' => $cliente->portal_token ? $portalBase.'/portal/'.$cliente->portal_token : null,
                'suscripciones_activas_count' => (int) ($cliente->suscripciones_activas_count ?? 0),
                'aliases' => $cliente->aliases->map(fn (ClienteAlias $alias): array => [
                    'id' => $alias->id,
                    'alias_original' => $alias->alias_original,
                    'alias_normalizado' => $alias->alias_normalizado,
                    'origen' => $alias->origen,
                ])->values(),
                'pendientes_count' => (int) ($cliente->pendientes_count ?? 0),
                'vencidas_count' => (int) ($cliente->vencidas_count ?? 0),
                'scoring' => (int) ($cliente->vencidas_count ?? 0) >= 2
                    ? 'riesgo_alto'
                    : ((int) ($cliente->vencidas_count ?? 0) === 1 ? 'regular' : 'puntual'),
                'pendientes_cents' => (int) ($cliente->pendientes_cents ?? 0),
                'pagadas_count' => (int) ($cliente->pagadas_count ?? 0),
                'pagadas_cents' => (int) ($cliente->pagadas_cents ?? 0),
                'deudas' => $cliente->deudas->map(fn (Deuda $deuda): array => [
                    'id' => $deuda->id,
                    'concepto' => $deuda->concepto,
                    'monto_cents' => $deuda->monto_cents,
                    'saldo_pendiente_cents' => $deuda->saldo_pendiente_cents,
                    'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                    'estado' => $deuda->estado->value,
                ])->values(),
                'suscripciones' => $cliente->suscripciones->map(fn ($sub): array => [
                    'id' => $sub->id,
                    'plan_nombre' => $sub->plan?->nombre ?? 'Plan',
                    'periodicidad' => $sub->plan?->periodicidad ?? 'mensual',
                    'monto_cents' => (int) ($sub->monto_personalizado_cents ?? ($sub->plan?->monto_cents ?? 0)),
                    'estado' => $sub->estado,
                    'proximo_vencimiento' => $sub->proximo_vencimiento->format('Y-m-d'),
                ])->values(),
            ]);

        return Inertia::render('Clientes/Index', [
            'clientes' => $clientes,
            'filters' => [
                'q' => $search,
            ],
        ]);
    }

    public function show(Request $request, Cliente $cliente): Response
    {
        $today = CarbonImmutable::now('America/Lima')->format('Y-m-d');
        $portalBase = $request->getSchemeAndHttpHost();

        $cliente->load([
            'aliases:id,cliente_id,alias_original,alias_normalizado,origen',
            'deudas' => fn ($query) => $query->orderByDesc('vencimiento')->orderByDesc('id'),
            'suscripciones.plan:id,nombre,monto_cents,periodicidad',
        ]);

        $notificaciones = NotificacionCobranza::query()
            ->with('deuda:id,concepto')
            ->where('cliente_id', $cliente->id)
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(fn (NotificacionCobranza $n): array => [
                'id' => $n->id,
                'canal' => $n->canal,
                'destino' => $n->destino,
                'mensaje' => $n->mensaje,
                'estado' => $n->estado,
                'deuda_concepto' => $n->deuda?->concepto ?? '-',
                'enviada_at' => $n->enviada_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
            ]);

        $openStates = [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada, DeudaEstado::EnVerificacion];
        $deudasAbiertas = $cliente->deudas->filter(fn (Deuda $d): bool => in_array($d->estado, $openStates, true));
        $deudasVencidas = $deudasAbiertas->filter(fn (Deuda $d): bool => $d->vencimiento->format('Y-m-d') < $today);
        $deudasPagadas = $cliente->deudas->filter(fn (Deuda $d): bool => $d->estado === DeudaEstado::Pagada);

        $gestiones = GestionCobranza::query()
            ->with('usuario:id,name')
            ->where('cliente_id', $cliente->id)
            ->orderByDesc('created_at')
            ->limit(25)
            ->get()
            ->map(fn (GestionCobranza $g): array => [
                'id' => $g->id,
                'canal' => $g->canal,
                'resultado' => $g->resultado,
                'resumen' => $g->resumen,
                'proximo_contacto_at' => $g->proximo_contacto_at?->format('Y-m-d'),
                'usuario' => $g->usuario?->name ?? 'Sistema',
                'created_at' => $g->created_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        $tickets = TicketSoporte::query()
            ->with('asignado:id,name')
            ->where('cliente_id', $cliente->id)
            ->orderByDesc('created_at')
            ->limit(15)
            ->get()
            ->map(fn (TicketSoporte $t): array => [
                'id' => $t->id,
                'asunto' => $t->asunto,
                'prioridad' => $t->prioridad,
                'estado' => $t->estado,
                'asignado' => $t->asignado?->name ?? 'Sin asignar',
                'created_at' => $t->created_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        return Inertia::render('Clientes/Show', [
            'cliente' => [
                'id' => $cliente->id,
                'nombre_completo' => $cliente->nombre_completo,
                'documento' => $cliente->documento,
                'telefono' => $cliente->telefono,
                'notas' => $cliente->notas,
                'activo' => $cliente->activo,
                'saldo_favor_cents' => (int) ($cliente->saldo_favor_cents ?? 0),
                'scoring' => $deudasVencidas->count() >= 2 ? 'riesgo_alto' : ($deudasVencidas->count() === 1 ? 'regular' : 'puntual'),
                'portal_url' => $cliente->portal_token ? $portalBase.'/portal/'.$cliente->portal_token : null,
                'aliases' => $cliente->aliases->map(fn (ClienteAlias $a): array => [
                    'id' => $a->id,
                    'alias_original' => $a->alias_original,
                    'alias_normalizado' => $a->alias_normalizado,
                    'origen' => $a->origen,
                ])->values(),
            ],
            'resumen' => [
                'pendiente_cents' => (int) $deudasAbiertas->sum('saldo_pendiente_cents'),
                'vencido_cents' => (int) $deudasVencidas->sum('saldo_pendiente_cents'),
                'pagado_cents' => (int) $deudasPagadas->sum('monto_cents'),
                'suscripciones_activas' => $cliente->suscripciones->where('estado', 'activa')->count(),
            ],
            'deudas' => $cliente->deudas->map(fn (Deuda $d): array => [
                'id' => $d->id,
                'concepto' => $d->concepto,
                'monto_cents' => $d->monto_cents,
                'monto_pagado_cents' => $d->monto_pagado_cents,
                'saldo_pendiente_cents' => $d->saldo_pendiente_cents,
                'vencimiento' => $d->vencimiento->format('Y-m-d'),
                'vencida' => in_array($d->estado, $openStates, true) && $d->vencimiento->format('Y-m-d') < $today,
                'estado' => $d->estado->value,
            ])->values(),
            'suscripciones' => $cliente->suscripciones->map(fn ($sub): array => [
                'id' => $sub->id,
                'plan_nombre' => $sub->plan?->nombre ?? 'Plan',
                'periodicidad' => $sub->plan?->periodicidad ?? 'mensual',
                'monto_cents' => (int) ($sub->monto_personalizado_cents ?? ($sub->plan?->monto_cents ?? 0)),
                'estado' => $sub->estado,
                'proximo_vencimiento' => $sub->proximo_vencimiento->format('Y-m-d'),
            ])->values(),
            'notificaciones' => $notificaciones,
            'gestiones' => $gestiones,
            'tickets' => $tickets,
        ]);
    }

    public function toggle(Cliente $cliente): RedirectResponse
    {
        $cliente->update(['activo' => ! $cliente->activo]);

        return back()->with('success', $cliente->activo ? 'Cliente activado.' : 'Cliente desactivado.');
    }

    public function store(StoreClienteRequest $request): RedirectResponse
    {
        Cliente::query()->create($request->validated());

        return back()->with('success', 'Cliente registrado correctamente.');
    }

    public function update(StoreClienteRequest $request, Cliente $cliente): RedirectResponse
    {
        $cliente->update($request->validated());

        return back()->with('success', 'Datos del cliente actualizados.');
    }

    public function storeAlias(Request $request, Cliente $cliente): RedirectResponse
    {
        $validated = $request->validate([
            'alias_original' => ['required', 'string', 'max:150'],
        ]);

        $normalizado = $this->normalizer->normalize($validated['alias_original']);

        if ($normalizado === null) {
            return back()->withErrors(['alias_original' => 'El alias ingresado no es válido.']);
        }

        ClienteAlias::query()->firstOrCreate(
            [
                'empresa_id' => $cliente->empresa_id,
                'cliente_id' => $cliente->id,
                'alias_normalizado' => $normalizado,
            ],
            [
                'alias_original' => trim($validated['alias_original']),
                'origen' => 'manual',
                'created_by' => $request->user()->id,
            ]
        );

        return back()->with('success', 'Alias agregado al cliente.');
    }

    public function destroyAlias(Cliente $cliente, ClienteAlias $alias): RedirectResponse
    {
        if ($alias->cliente_id !== $cliente->id) {
            abort(404);
        }

        $alias->delete();

        return back()->with('success', 'Alias eliminado.');
    }

    public function downloadTemplate(): StreamedResponse
    {
        return $this->excelImportService->generateClientesTemplate();
    }

    public function import(Request $request): RedirectResponse
    {
        $request->validate([
            'archivo' => ['required', 'file', 'mimes:xlsx,xls,csv,txt', 'max:5120'],
        ]);

        $summary = $this->excelImportService->importClientes(
            file: $request->file('archivo'),
            empresaId: (string) $request->user()->empresa_id,
            userId: (string) $request->user()->id,
        );

        $message = "Importación completada: {$summary['creados']} nuevos, {$summary['actualizados']} actualizados.";

        return back()
            ->with('success', $message)
            ->with('import_summary', $summary);
    }
}

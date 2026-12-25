<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Cliente;
use App\Models\Plan;
use App\Models\Suscripcion;
use App\Services\Billing\SubscriptionBillingService;
use App\Support\MoneyParser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SuscripcionController extends Controller
{
    public function __construct(
        private readonly SubscriptionBillingService $billingService,
    ) {}

    public function index(): Response
    {
        $planes = Plan::query()
            ->withCount('suscripciones')
            ->orderBy('nombre')
            ->get()
            ->map(fn (Plan $plan): array => [
                'id' => $plan->id,
                'nombre' => $plan->nombre,
                'descripcion' => $plan->descripcion,
                'monto_cents' => $plan->monto_cents,
                'periodicidad' => $plan->periodicidad,
                'dia_vencimiento_default' => $plan->dia_vencimiento_default,
                'mora_diaria_cents' => $plan->mora_diaria_cents,
                'activo' => $plan->activo,
                'suscripciones_count' => $plan->suscripciones_count,
            ]);

        $suscripciones = Suscripcion::query()
            ->with(['cliente:id,nombre_completo,documento', 'plan:id,nombre,monto_cents,periodicidad'])
            ->orderBy('proximo_vencimiento')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (Suscripcion $sub): array => [
                'id' => $sub->id,
                'cliente_id' => $sub->cliente_id,
                'cliente_nombre' => $sub->cliente?->nombre_completo ?? 'Sin cliente',
                'cliente_documento' => $sub->cliente?->documento,
                'plan_id' => $sub->plan_id,
                'plan_nombre' => $sub->plan?->nombre ?? 'Sin plan',
                'periodicidad' => $sub->plan?->periodicidad ?? 'mensual',
                'monto_cents' => $sub->monto_personalizado_cents ?? ($sub->plan?->monto_cents ?? 0),
                'estado' => $sub->estado,
                'fecha_inicio' => $sub->fecha_inicio->format('Y-m-d'),
                'proximo_vencimiento' => $sub->proximo_vencimiento->format('Y-m-d'),
                'dia_vencimiento' => $sub->dia_vencimiento,
                'ultimo_periodo_generado' => $sub->ultimo_periodo_generado,
            ]);

        $clientes = Cliente::query()
            ->where('activo', true)
            ->orderBy('nombre_completo')
            ->limit(25)
            ->get(['id', 'nombre_completo', 'documento']);

        $mrrCents = (int) Suscripcion::query()
            ->join('planes', 'planes.id', '=', 'suscripciones.plan_id')
            ->where('suscripciones.estado', 'activa')
            ->selectRaw('coalesce(sum(coalesce(suscripciones.monto_personalizado_cents, planes.monto_cents)), 0) as total')
            ->value('total');

        $activasCount = Suscripcion::query()->where('estado', 'activa')->count();

        return Inertia::render('Suscripciones/Index', [
            'planes' => $planes,
            'suscripciones' => $suscripciones,
            'clientes' => $clientes,
            'resumen' => [
                'mrr_cents' => $mrrCents,
                'activas_count' => $activasCount,
                'planes_count' => $planes->count(),
            ],
        ]);
    }

    public function storePlan(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'nombre' => ['required', 'string', 'max:140'],
            'descripcion' => ['nullable', 'string', 'max:500'],
            'monto_soles' => ['required', 'string'],
            'periodicidad' => ['required', 'in:semanal,quincenal,mensual,anual'],
            'dia_vencimiento_default' => ['required', 'integer', 'min:1', 'max:28'],
            'mora_diaria_soles' => ['nullable', 'string'],
        ]);

        $montoCents = MoneyParser::solesToCents($validated['monto_soles']);
        $moraCents = isset($validated['mora_diaria_soles']) && trim($validated['mora_diaria_soles']) !== ''
            ? MoneyParser::solesToCents($validated['mora_diaria_soles'])
            : 0;

        Plan::query()->create([
            'nombre' => $validated['nombre'],
            'descripcion' => $validated['descripcion'] ?? null,
            'monto_cents' => $montoCents,
            'periodicidad' => $validated['periodicidad'],
            'dia_vencimiento_default' => (int) $validated['dia_vencimiento_default'],
            'mora_diaria_cents' => max(0, $moraCents),
            'activo' => true,
        ]);

        return back()->with('success', 'Plan registrado correctamente.');
    }

    public function storeSuscripcion(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'cliente_id' => ['required', 'integer'],
            'plan_id' => ['required', 'integer'],
            'fecha_inicio' => ['required', 'date'],
            'proximo_vencimiento' => ['required', 'date'],
            'dia_vencimiento' => ['required', 'integer', 'min:1', 'max:28'],
            'monto_personalizado_soles' => ['nullable', 'string'],
        ]);

        $cliente = Cliente::query()->findOrFail((int) $validated['cliente_id']);
        $plan = Plan::query()->findOrFail((int) $validated['plan_id']);

        $montoPersonalizado = isset($validated['monto_personalizado_soles']) && trim($validated['monto_personalizado_soles']) !== ''
            ? MoneyParser::solesToCents($validated['monto_personalizado_soles'])
            : null;

        Suscripcion::query()->create([
            'empresa_id' => $cliente->empresa_id,
            'cliente_id' => $cliente->id,
            'plan_id' => $plan->id,
            'estado' => 'activa',
            'fecha_inicio' => $validated['fecha_inicio'],
            'proximo_vencimiento' => $validated['proximo_vencimiento'],
            'dia_vencimiento' => (int) $validated['dia_vencimiento'],
            'monto_personalizado_cents' => $montoPersonalizado,
        ]);

        return back()->with('success', 'Suscripción creada correctamente.');
    }

    public function updateEstado(Request $request, Suscripcion $suscripcion): RedirectResponse
    {
        $validated = $request->validate([
            'estado' => ['required', 'in:activa,pausada,suspendida,cancelada'],
        ]);

        $suscripcion->update(['estado' => $validated['estado']]);

        return back()->with('success', 'Estado de suscripción actualizado.');
    }

    public function generarCiclo(): RedirectResponse
    {
        $resultado = $this->billingService->generarCuotasPendientes();
        $total = MoneyParser::formatCents($resultado['monto_total_cents']);

        return back()->with(
            'success',
            "Ciclo ejecutado: {$resultado['generadas']} cuotas generadas por {$total}."
        );
    }

    public function generarCuotaIndividual(Suscripcion $suscripcion): RedirectResponse
    {
        $suscripcion->load(['plan', 'cliente']);
        $montoCents = (int) ($suscripcion->monto_personalizado_cents ?? ($suscripcion->plan?->monto_cents ?? 0));

        \App\Models\Deuda::query()->create([
            'empresa_id' => $suscripcion->empresa_id,
            'cliente_id' => $suscripcion->cliente_id,
            'suscripcion_id' => $suscripcion->id,
            'concepto' => ($suscripcion->plan?->nombre ?? 'Plan').' - '.$suscripcion->proximo_vencimiento->format('m/Y'),
            'monto_cents' => $montoCents,
            'monto_pagado_cents' => 0,
            'saldo_pendiente_cents' => $montoCents,
            'vencimiento' => $suscripcion->proximo_vencimiento->format('Y-m-d'),
            'estado' => \App\Enums\DeudaEstado::Pendiente,
        ]);

        $siguiente = \Carbon\CarbonImmutable::parse($suscripcion->proximo_vencimiento)->addMonthNoOverflow();
        $suscripcion->update([
            'ultimo_periodo_generado' => $suscripcion->proximo_vencimiento->format('Y-m'),
            'proximo_vencimiento' => $siguiente->format('Y-m-d'),
        ]);

        return back()->with('success', 'Cuota individual emitida para esta suscripción.');
    }
}

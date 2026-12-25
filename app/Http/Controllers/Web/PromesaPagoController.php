<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Http\Controllers\Controller;
use App\Models\AuditoriaEvento;
use App\Models\Deuda;
use App\Models\PromesaPago;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class PromesaPagoController extends Controller
{
    public function index(Request $request): Response
    {
        $estado = $request->string('estado')->toString() ?: 'todas';
        $today = CarbonImmutable::today('America/Lima')->toDateString();

        PromesaPago::query()
            ->where('estado', 'vigente')
            ->whereDate('fecha_limite', '<', $today)
            ->update(['estado' => 'incumplida']);

        $query = PromesaPago::query()
            ->with([
                'cliente:id,nombre_completo,documento,telefono',
                'deuda:id,concepto,monto_cents,saldo_pendiente_cents,vencimiento,estado',
                'usuario:id,name',
            ]);

        if ($estado !== 'todas') {
            $query->where('estado', $estado);
        }

        $promesas = $query
            ->orderBy('fecha_limite')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (PromesaPago $p): array => [
                'id' => $p->id,
                'cliente_id' => $p->cliente_id,
                'cliente_nombre' => $p->cliente?->nombre_completo ?? 'Cliente',
                'cliente_telefono' => $p->cliente?->telefono,
                'deuda_id' => $p->deuda_id,
                'deuda_concepto' => $p->deuda?->concepto ?? '-',
                'monto_prometido_cents' => $p->monto_prometido_cents,
                'fecha_limite' => $p->fecha_limite->format('Y-m-d'),
                'estado' => $p->estado,
                'notas' => $p->notas,
                'usuario_nombre' => $p->usuario?->name ?? 'Sistema',
            ]);

        $deudasAbiertas = Deuda::query()
            ->with('cliente:id,nombre_completo')
            ->whereIn('estado', [DeudaEstado::Pendiente->value, DeudaEstado::ParcialmentePagada->value])
            ->orderBy('vencimiento')
            ->limit(150)
            ->get()
            ->map(fn (Deuda $d): array => [
                'id' => $d->id,
                'label' => ($d->cliente?->nombre_completo ?? 'Cliente').' · '.$d->concepto,
                'saldo_cents' => $d->saldo_pendiente_cents > 0 ? $d->saldo_pendiente_cents : $d->monto_cents,
            ]);

        $resumen = [
            'vigentes_count' => PromesaPago::query()->where('estado', 'vigente')->count(),
            'vigentes_cents' => (int) PromesaPago::query()->where('estado', 'vigente')->sum('monto_prometido_cents'),
            'vencen_hoy_count' => PromesaPago::query()->where('estado', 'vigente')->whereDate('fecha_limite', $today)->count(),
            'incumplidas_count' => PromesaPago::query()->where('estado', 'incumplida')->count(),
        ];

        return Inertia::render('Cobranza/Promesas', [
            'promesas' => $promesas,
            'deudasAbiertas' => $deudasAbiertas,
            'resumen' => $resumen,
            'filters' => [
                'estado' => $estado,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'deuda_id' => ['required', 'uuid'],
            'fecha_limite' => ['required', 'date'],
            'monto_prometido_soles' => ['nullable', 'string'],
            'notas' => ['nullable', 'string', 'max:500'],
        ]);

        $deuda = Deuda::query()->findOrFail((string) $validated['deuda_id']);
        $saldo = $deuda->saldo_pendiente_cents > 0 ? $deuda->saldo_pendiente_cents : $deuda->monto_cents;
        $montoCents = ! empty($validated['monto_prometido_soles'])
            ? MoneyParser::solesToCents((string) $validated['monto_prometido_soles'])
            : $saldo;

        if ($montoCents <= 0) {
            return back()->with('error', 'El monto prometido debe ser mayor a cero.');
        }

        $promesa = PromesaPago::query()->create([
            'empresa_id' => $deuda->empresa_id,
            'cliente_id' => $deuda->cliente_id,
            'deuda_id' => $deuda->id,
            'usuario_id' => (string) $request->user()->id,
            'monto_prometido_cents' => $montoCents,
            'fecha_limite' => $validated['fecha_limite'],
            'estado' => 'vigente',
            'notas' => ($validated['notas'] ?? null) ?: null,
        ]);

        AuditoriaEvento::query()->create([
            'empresa_id' => $deuda->empresa_id,
            'usuario_id' => (string) $request->user()->id,
            'evento' => 'promesa.creada',
            'entidad_tipo' => 'promesa_pago',
            'entidad_id' => $promesa->id,
            'ip_address' => $request->ip(),
            'metadata' => [
                'deuda_id' => $deuda->id,
                'fecha_limite' => $validated['fecha_limite'],
                'monto_cents' => $montoCents,
            ],
            'created_at' => now(),
        ]);

        return back()->with('success', 'Promesa de pago registrada. Los avisos automáticos se pausarán hasta la fecha acordada.');
    }

    public function updateEstado(Request $request, PromesaPago $promesa): RedirectResponse
    {
        $validated = $request->validate([
            'estado' => ['required', 'in:vigente,cumplida,incumplida,cancelada'],
        ]);

        $promesa->update([
            'estado' => $validated['estado'],
            'cumplida_at' => $validated['estado'] === 'cumplida' ? now() : null,
        ]);

        return back()->with('success', 'Estado de promesa actualizado.');
    }

    public function fraccionar(Request $request, Deuda $deuda): RedirectResponse
    {
        if (! in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada], true)) {
            return back()->with('error', 'Solo se pueden fraccionar deudas pendientes o parciales.');
        }

        $validated = $request->validate([
            'cuotas' => ['required', 'integer', 'min:2', 'max:12'],
            'primera_fecha' => ['required', 'date'],
            'frecuencia' => ['required', 'in:semanal,quincenal,mensual'],
        ]);

        $cuotas = (int) $validated['cuotas'];
        $saldo = $deuda->saldo_pendiente_cents > 0 ? $deuda->saldo_pendiente_cents : $deuda->monto_cents;
        $baseCents = intdiv($saldo, $cuotas);
        $residuo = $saldo - ($baseCents * $cuotas);
        $fecha = CarbonImmutable::parse($validated['primera_fecha']);

        DB::transaction(function () use ($deuda, $cuotas, $saldo, $baseCents, $residuo, $fecha, $validated, $request): void {
            $deuda->forceFill([
                'estado' => DeudaEstado::Anulada,
                'saldo_pendiente_cents' => 0,
            ])->save();

            for ($i = 1; $i <= $cuotas; $i++) {
                $montoCuota = $baseCents + ($i === 1 ? $residuo : 0);
                $vencimiento = match ($validated['frecuencia']) {
                    'semanal' => $fecha->addWeeks($i - 1),
                    'quincenal' => $fecha->addDays(15 * ($i - 1)),
                    default => $fecha->addMonths($i - 1),
                };

                Deuda::query()->create([
                    'empresa_id' => $deuda->empresa_id,
                    'cliente_id' => $deuda->cliente_id,
                    'cobrador_id' => $deuda->cobrador_id,
                    'concepto' => "{$deuda->concepto} (Acuerdo {$i}/{$cuotas})",
                    'monto_cents' => $montoCuota,
                    'monto_pagado_cents' => 0,
                    'saldo_pendiente_cents' => $montoCuota,
                    'vencimiento' => $vencimiento->toDateString(),
                    'estado' => DeudaEstado::Pendiente,
                ]);
            }

            AuditoriaEvento::query()->create([
                'empresa_id' => $deuda->empresa_id,
                'usuario_id' => (string) $request->user()->id,
                'evento' => 'deuda.fraccionada',
                'entidad_tipo' => 'deuda',
                'entidad_id' => $deuda->id,
                'ip_address' => $request->ip(),
                'metadata' => [
                    'cuotas' => $cuotas,
                    'frecuencia' => $validated['frecuencia'],
                    'monto_original_cents' => $saldo,
                ],
                'created_at' => now(),
            ]);
        });

        return back()->with('success', "Deuda fraccionada en {$cuotas} cuotas acordadas.");
    }
}

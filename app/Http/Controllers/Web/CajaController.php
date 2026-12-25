<?php

namespace App\Http\Controllers\Web;

use App\Enums\PagoEstado;
use App\Http\Controllers\Controller;
use App\Models\AuditoriaEvento;
use App\Models\PagoRecibido;
use App\Models\TurnoCaja;
use App\Support\MoneyParser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CajaController extends Controller
{
    public function index(Request $request): Response
    {
        $turnoAbierto = TurnoCaja::query()
            ->with(['usuario:id,name', 'sucursal:id,nombre'])
            ->where('estado', 'abierto')
            ->orderByDesc('id')
            ->first();

        $resumenTurno = null;
        if ($turnoAbierto !== null) {
            $efectivoCobrado = $this->sumCashSince($turnoAbierto->abierto_at);
            $digitalCobrado = $this->sumDigitalSince($turnoAbierto->abierto_at);

            $resumenTurno = [
                'id' => $turnoAbierto->id,
                'usuario' => $turnoAbierto->usuario?->name ?? '-',
                'sucursal' => $turnoAbierto->sucursal?->nombre ?? 'Principal',
                'abierto_at' => $turnoAbierto->abierto_at->setTimezone('America/Lima')->format('Y-m-d H:i'),
                'monto_inicial_cents' => $turnoAbierto->monto_inicial_cents,
                'efectivo_cobrado_cents' => $efectivoCobrado,
                'efectivo_esperado_cents' => $turnoAbierto->monto_inicial_cents + $efectivoCobrado,
                'digital_conciliado_cents' => $digitalCobrado,
            ];
        }

        $historial = TurnoCaja::query()
            ->with(['usuario:id,name', 'sucursal:id,nombre'])
            ->where('estado', 'cerrado')
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(fn (TurnoCaja $t): array => [
                'id' => $t->id,
                'usuario' => $t->usuario?->name ?? '-',
                'sucursal' => $t->sucursal?->nombre ?? 'Principal',
                'abierto_at' => $t->abierto_at->setTimezone('America/Lima')->format('Y-m-d H:i'),
                'cerrado_at' => $t->cerrado_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
                'monto_inicial_cents' => $t->monto_inicial_cents,
                'efectivo_esperado_cents' => $t->efectivo_esperado_cents,
                'efectivo_contado_cents' => (int) ($t->efectivo_contado_cents ?? 0),
                'diferencia_cents' => (int) ($t->diferencia_cents ?? 0),
                'digital_conciliado_cents' => $t->digital_conciliado_cents,
                'observaciones' => $t->observaciones,
            ]);

        return Inertia::render('Caja/Index', [
            'turnoAbierto' => $resumenTurno,
            'historial' => $historial,
        ]);
    }

    public function abrir(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'monto_inicial_soles' => ['required', 'string'],
        ]);

        if (TurnoCaja::query()->where('estado', 'abierto')->exists()) {
            return back()->with('error', 'Ya existe un turno de caja abierto.');
        }

        $montoInicial = max(0, MoneyParser::solesToCents($validated['monto_inicial_soles']));

        TurnoCaja::query()->create([
            'empresa_id' => $request->user()->empresa_id,
            'sucursal_id' => $request->user()->sucursal_id,
            'usuario_id' => $request->user()->id,
            'estado' => 'abierto',
            'monto_inicial_cents' => $montoInicial,
            'efectivo_esperado_cents' => $montoInicial,
            'digital_conciliado_cents' => 0,
            'abierto_at' => now(),
        ]);

        return back()->with('success', 'Turno de caja abierto correctamente.');
    }

    public function cerrar(Request $request, TurnoCaja $turno): RedirectResponse
    {
        if ($turno->estado !== 'abierto') {
            return back()->with('error', 'Este turno ya fue cerrado.');
        }

        $validated = $request->validate([
            'efectivo_contado_soles' => ['required', 'string'],
            'observaciones' => ['nullable', 'string', 'max:500'],
        ]);

        $efectivoCobrado = $this->sumCashSince($turno->abierto_at);
        $digitalCobrado = $this->sumDigitalSince($turno->abierto_at);
        $esperado = $turno->monto_inicial_cents + $efectivoCobrado;
        $contado = max(0, MoneyParser::solesToCents($validated['efectivo_contado_soles']));
        $diferencia = $contado - $esperado;

        $turno->update([
            'estado' => 'cerrado',
            'efectivo_esperado_cents' => $esperado,
            'efectivo_contado_cents' => $contado,
            'diferencia_cents' => $diferencia,
            'digital_conciliado_cents' => $digitalCobrado,
            'observaciones' => $validated['observaciones'] ?? null,
            'cerrado_at' => now(),
        ]);

        return back()->with('success', 'Turno de caja cerrado y arqueo registrado.');
    }

    private function sumCashSince($since): int
    {
        $events = AuditoriaEvento::query()
            ->where('evento', 'deuda.pago_manual')
            ->where('created_at', '>=', $since)
            ->get(['metadata']);

        $total = 0;
        foreach ($events as $ev) {
            if (($ev->metadata['metodo'] ?? '') === 'efectivo') {
                $total += (int) ($ev->metadata['monto_cents'] ?? 0);
            }
        }

        return $total;
    }

    private function sumDigitalSince($since): int
    {
        return (int) PagoRecibido::query()
            ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
            ->where('fecha_pago', '>=', $since)
            ->sum('monto_cents');
    }
}

<?php

namespace App\Http\Controllers\Web;

use App\Enums\PagoEstado;
use App\Http\Controllers\Controller;
use App\Models\AuditoriaEvento;
use App\Models\MovimientoCaja;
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
            $egresos = $this->sumMovimientos($turnoAbierto->id, 'egreso');
            $ingresosExtra = $this->sumMovimientos($turnoAbierto->id, 'ingreso_extra');

            $resumenTurno = [
                'id' => $turnoAbierto->id,
                'usuario' => $turnoAbierto->usuario?->name ?? '-',
                'sucursal' => $turnoAbierto->sucursal?->nombre ?? 'Principal',
                'abierto_at' => $turnoAbierto->abierto_at->setTimezone('America/Lima')->format('Y-m-d H:i'),
                'monto_inicial_cents' => $turnoAbierto->monto_inicial_cents,
                'efectivo_cobrado_cents' => $efectivoCobrado,
                'egresos_cents' => $egresos,
                'ingresos_extra_cents' => $ingresosExtra,
                'efectivo_esperado_cents' => $turnoAbierto->monto_inicial_cents + $efectivoCobrado + $ingresosExtra - $egresos,
                'digital_conciliado_cents' => $digitalCobrado,
            ];
        }

        $movimientos = MovimientoCaja::query()
            ->with('usuario:id,name')
            ->orderByDesc('fecha_movimiento')
            ->limit(40)
            ->get()
            ->map(fn (MovimientoCaja $m): array => [
                'id' => $m->id,
                'tipo' => $m->tipo,
                'categoria' => $m->categoria,
                'monto_cents' => $m->monto_cents,
                'descripcion' => $m->descripcion,
                'comprobante_ref' => $m->comprobante_ref,
                'usuario' => $m->usuario?->name ?? '-',
                'fecha' => $m->fecha_movimiento?->setTimezone('America/Lima')->format('Y-m-d H:i'),
            ]);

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
            'movimientos' => $movimientos,
        ]);
    }

    public function storeMovimiento(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'tipo' => ['required', 'in:egreso,ingreso_extra'],
            'categoria' => ['required', 'in:gasto_operativo,proveedor,devolucion,retiro_banco,otro'],
            'monto_soles' => ['required', 'string'],
            'descripcion' => ['required', 'string', 'max:220'],
            'comprobante_ref' => ['nullable', 'string', 'max:80'],
        ]);

        $montoCents = MoneyParser::solesToCents($validated['monto_soles']);
        if ($montoCents <= 0) {
            return back()->with('error', 'El monto del movimiento debe ser mayor a cero.');
        }

        $turnoAbierto = TurnoCaja::query()->where('estado', 'abierto')->orderByDesc('id')->first();

        MovimientoCaja::query()->create([
            'empresa_id' => (string) $request->user()->empresa_id,
            'turno_caja_id' => $turnoAbierto?->id,
            'usuario_id' => (string) $request->user()->id,
            'tipo' => $validated['tipo'],
            'categoria' => $validated['categoria'],
            'monto_cents' => $montoCents,
            'descripcion' => trim($validated['descripcion']),
            'comprobante_ref' => ! empty($validated['comprobante_ref']) ? trim((string) $validated['comprobante_ref']) : null,
            'fecha_movimiento' => now(),
        ]);

        return back()->with('success', $validated['tipo'] === 'egreso' ? 'Egreso registrado en caja.' : 'Ingreso extra registrado en caja.');
    }

    public function destroyMovimiento(MovimientoCaja $movimiento): RedirectResponse
    {
        $movimiento->delete();

        return back()->with('success', 'Movimiento de caja eliminado.');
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
        $egresos = $this->sumMovimientos($turno->id, 'egreso');
        $ingresosExtra = $this->sumMovimientos($turno->id, 'ingreso_extra');
        $esperado = $turno->monto_inicial_cents + $efectivoCobrado + $ingresosExtra - $egresos;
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

    private function sumMovimientos(string $turnoId, string $tipo): int
    {
        return (int) MovimientoCaja::query()
            ->where('turno_caja_id', $turnoId)
            ->where('tipo', $tipo)
            ->sum('monto_cents');
    }

    private function sumDigitalSince($since): int
    {
        return (int) PagoRecibido::query()
            ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
            ->where('fecha_pago', '>=', $since)
            ->sum('monto_cents');
    }
}

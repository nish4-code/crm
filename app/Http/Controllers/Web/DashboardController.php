<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Enums\PagoEstado;
use App\Http\Controllers\Controller;
use App\Models\CuentaReceptora;
use App\Models\Deuda;
use App\Models\Dispositivo;
use App\Models\PagoRecibido;
use Carbon\CarbonImmutable;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function index(): Response
    {
        $now = CarbonImmutable::now('America/Lima');
        $startOfToday = $now->startOfDay();
        $startOfMonth = $now->startOfMonth();
        $startOf14Days = $now->subDays(13)->startOfDay();

        $cobradoMesCents = (int) PagoRecibido::query()
            ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
            ->where('fecha_pago', '>=', $startOfMonth)
            ->sum('monto_cents');

        $pendienteCobroCents = (int) Deuda::query()
            ->whereIn('estado', [DeudaEstado::Pendiente, DeudaEstado::EnVerificacion])
            ->sum('monto_cents');

        $porRevisarCount = PagoRecibido::query()
            ->where('estado', PagoEstado::EnRevision)
            ->count();

        $conciliadoHoyCents = (int) PagoRecibido::query()
            ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
            ->where('fecha_pago', '>=', $startOfToday)
            ->sum('monto_cents');

        $pagosMesCount = PagoRecibido::query()
            ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
            ->where('fecha_pago', '>=', $startOfMonth)
            ->count();

        $autoConciliadosMesCount = PagoRecibido::query()
            ->where('estado', PagoEstado::AutoConciliado)
            ->where('fecha_pago', '>=', $startOfMonth)
            ->count();

        $vencidasCount = Deuda::query()
            ->whereIn('estado', [DeudaEstado::Pendiente, DeudaEstado::EnVerificacion])
            ->whereDate('vencimiento', '<', $now->format('Y-m-d'))
            ->count();

        $pagos14Dias = PagoRecibido::query()
            ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
            ->where('fecha_pago', '>=', $startOf14Days)
            ->get(['monto_cents', 'fecha_pago']);

        $serieDiaria = [];
        for ($i = 13; $i >= 0; $i--) {
            $day = $now->subDays($i);
            $dayKey = $day->format('Y-m-d');
            $dayPagos = $pagos14Dias->filter(
                fn (PagoRecibido $pago): bool => $pago->fecha_pago->setTimezone('America/Lima')->format('Y-m-d') === $dayKey
            );

            $serieDiaria[] = [
                'fecha' => $dayKey,
                'etiqueta' => $day->format('d/m'),
                'monto_cents' => (int) $dayPagos->sum('monto_cents'),
                'cantidad' => $dayPagos->count(),
            ];
        }

        $ultimosPagos = PagoRecibido::query()
            ->with(['cuentaReceptora:id,nombre', 'deuda.cliente:id,nombre_completo'])
            ->orderByDesc('fecha_pago')
            ->limit(8)
            ->get()
            ->map(fn (PagoRecibido $pago): array => [
                'id' => $pago->id,
                'pagador_raw' => $pago->pagador_raw ?? 'Sin identificar',
                'monto_cents' => $pago->monto_cents ?? 0,
                'proveedor' => $pago->proveedor,
                'cuenta_nombre' => $pago->cuentaReceptora?->nombre ?? 'Sin cuenta',
                'cliente_nombre' => $pago->deuda?->cliente?->nombre_completo,
                'estado' => $pago->estado->value,
                'motivo_revision' => $pago->motivo_revision?->value,
                'fecha_pago' => $pago->fecha_pago->setTimezone('America/Lima')->toIso8601String(),
            ]);

        $cuentas = CuentaReceptora::query()
            ->where('activo', true)
            ->orderBy('nombre')
            ->get()
            ->map(function (CuentaReceptora $cuenta) use ($startOfToday, $startOfMonth): array {
                $pagosMes = PagoRecibido::query()
                    ->where('cuenta_receptora_id', $cuenta->id)
                    ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
                    ->where('fecha_pago', '>=', $startOfMonth);

                $pagosHoy = PagoRecibido::query()
                    ->where('cuenta_receptora_id', $cuenta->id)
                    ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
                    ->where('fecha_pago', '>=', $startOfToday);

                return [
                    'id' => $cuenta->id,
                    'nombre' => $cuenta->nombre,
                    'proveedor' => $cuenta->proveedor,
                    'identificador' => $cuenta->identificador,
                    'total_hoy_cents' => (int) (clone $pagosHoy)->sum('monto_cents'),
                    'total_mes_cents' => (int) (clone $pagosMes)->sum('monto_cents'),
                    'cantidad_mes' => (clone $pagosMes)->count(),
                ];
            });

        $dispositivos = Dispositivo::query()
            ->with('cuentaReceptora:id,nombre')
            ->orderBy('nombre')
            ->get()
            ->map(function (Dispositivo $dispositivo) use ($now): array {
                $ultimoPing = $dispositivo->ultimo_ping_at?->setTimezone('America/Lima');
                $minutosSinPing = $ultimoPing ? (int) $ultimoPing->diffInMinutes($now) : null;

                $salud = 'inactivo';
                if ($dispositivo->activo && $minutosSinPing !== null) {
                    if ($minutosSinPing <= 30) {
                        $salud = 'activo';
                    } elseif ($minutosSinPing <= 180) {
                        $salud = 'alerta';
                    } else {
                        $salud = 'sin_senal';
                    }
                }

                return [
                    'id' => $dispositivo->id,
                    'nombre' => $dispositivo->nombre,
                    'cuenta_nombre' => $dispositivo->cuentaReceptora?->nombre ?? 'Sin cuenta',
                    'activo' => $dispositivo->activo,
                    'salud' => $salud,
                    'minutos_sin_ping' => $minutosSinPing,
                    'ultimo_ping_at' => $ultimoPing?->toIso8601String(),
                ];
            });

        return Inertia::render('Dashboard/Index', [
            'kpis' => [
                'cobrado_mes_cents' => $cobradoMesCents,
                'pendiente_cobro_cents' => $pendienteCobroCents,
                'por_revisar_count' => $porRevisarCount,
                'conciliado_hoy_cents' => $conciliadoHoyCents,
                'pagos_mes_count' => $pagosMesCount,
                'auto_conciliados_mes_count' => $autoConciliadosMesCount,
                'vencidas_count' => $vencidasCount,
            ],
            'serieDiaria' => $serieDiaria,
            'ultimosPagos' => $ultimosPagos,
            'cuentas' => $cuentas,
            'dispositivos' => $dispositivos,
        ]);
    }
}

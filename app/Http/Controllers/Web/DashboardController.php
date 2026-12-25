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
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function index(): Response
    {
        $tz = 'America/Lima';
        $now = CarbonImmutable::now($tz);
        $startOfToday = $now->startOfDay();
        $startOfMonth = $now->startOfMonth();
        $startOfPrevMonth = $now->subMonthNoOverflow()->startOfMonth();
        $endOfPrevMonth = $now->subMonthNoOverflow()->endOfMonth();
        $startOf14Days = $now->subDays(13)->startOfDay();
        $todayDate = $now->format('Y-m-d');
        $d15 = $now->subDays(15)->format('Y-m-d');
        $d30 = $now->subDays(30)->format('Y-m-d');

        $auto = PagoEstado::AutoConciliado->value;
        $asignado = PagoEstado::Asignado->value;
        $enRevision = PagoEstado::EnRevision->value;
        $pendiente = DeudaEstado::Pendiente->value;
        $parcial = DeudaEstado::ParcialmentePagada->value;
        $enVerificacion = DeudaEstado::EnVerificacion->value;

        $pagosKpi = PagoRecibido::query()
            ->selectRaw(
                'coalesce(sum(case when estado in (?, ?) and fecha_pago >= ? then monto_cents else 0 end), 0) as cobrado_mes_cents,
                coalesce(sum(case when estado in (?, ?) and fecha_pago between ? and ? then monto_cents else 0 end), 0) as cobrado_mes_anterior_cents,
                coalesce(sum(case when estado in (?, ?) and fecha_pago >= ? then monto_cents else 0 end), 0) as conciliado_hoy_cents,
                sum(case when estado in (?, ?) and fecha_pago >= ? then 1 else 0 end) as pagos_mes_count,
                sum(case when estado = ? and fecha_pago >= ? then 1 else 0 end) as auto_conciliados_mes_count,
                sum(case when estado = ? then 1 else 0 end) as por_revisar_count',
                [
                    $auto, $asignado, $startOfMonth,
                    $auto, $asignado, $startOfPrevMonth, $endOfPrevMonth,
                    $auto, $asignado, $startOfToday,
                    $auto, $asignado, $startOfMonth,
                    $auto, $startOfMonth,
                    $enRevision,
                ]
            )
            ->first();

        $deudasKpi = Deuda::query()
            ->selectRaw(
                'coalesce(sum(case when estado in (?, ?, ?) then saldo_pendiente_cents else 0 end), 0) as pendiente_cobro_cents,
                coalesce(sum(case when estado in (?, ?, ?) and vencimiento < ? then saldo_pendiente_cents else 0 end), 0) as vencido_cents,
                sum(case when estado in (?, ?, ?) and vencimiento < ? then 1 else 0 end) as vencidas_count,
                coalesce(sum(case when estado in (?, ?, ?) and vencimiento >= ? then saldo_pendiente_cents else 0 end), 0) as al_dia_cents,
                sum(case when estado in (?, ?, ?) and vencimiento >= ? then 1 else 0 end) as al_dia_count,
                coalesce(sum(case when estado in (?, ?, ?) and vencimiento < ? and vencimiento >= ? then saldo_pendiente_cents else 0 end), 0) as mora_1_15_cents,
                sum(case when estado in (?, ?, ?) and vencimiento < ? and vencimiento >= ? then 1 else 0 end) as mora_1_15_count,
                coalesce(sum(case when estado in (?, ?, ?) and vencimiento < ? and vencimiento >= ? then saldo_pendiente_cents else 0 end), 0) as mora_16_30_cents,
                sum(case when estado in (?, ?, ?) and vencimiento < ? and vencimiento >= ? then 1 else 0 end) as mora_16_30_count,
                coalesce(sum(case when estado in (?, ?, ?) and vencimiento < ? then saldo_pendiente_cents else 0 end), 0) as mora_30_plus_cents,
                sum(case when estado in (?, ?, ?) and vencimiento < ? then 1 else 0 end) as mora_30_plus_count',
                [
                    $pendiente, $parcial, $enVerificacion,
                    $pendiente, $parcial, $enVerificacion, $todayDate,
                    $pendiente, $parcial, $enVerificacion, $todayDate,
                    $pendiente, $parcial, $enVerificacion, $todayDate,
                    $pendiente, $parcial, $enVerificacion, $todayDate,
                    $pendiente, $parcial, $enVerificacion, $todayDate, $d15,
                    $pendiente, $parcial, $enVerificacion, $todayDate, $d15,
                    $pendiente, $parcial, $enVerificacion, $d15, $d30,
                    $pendiente, $parcial, $enVerificacion, $d15, $d30,
                    $pendiente, $parcial, $enVerificacion, $d30,
                    $pendiente, $parcial, $enVerificacion, $d30,
                ]
            )
            ->first();

        $aging = [
            [
                'tramo' => 'Al día',
                'monto_cents' => (int) ($deudasKpi->al_dia_cents ?? 0),
                'cantidad' => (int) ($deudasKpi->al_dia_count ?? 0),
                'color' => '#059669',
            ],
            [
                'tramo' => '1–15 días',
                'monto_cents' => (int) ($deudasKpi->mora_1_15_cents ?? 0),
                'cantidad' => (int) ($deudasKpi->mora_1_15_count ?? 0),
                'color' => '#d97706',
            ],
            [
                'tramo' => '16–30 días',
                'monto_cents' => (int) ($deudasKpi->mora_16_30_cents ?? 0),
                'cantidad' => (int) ($deudasKpi->mora_16_30_count ?? 0),
                'color' => '#ea580c',
            ],
            [
                'tramo' => '+30 días',
                'monto_cents' => (int) ($deudasKpi->mora_30_plus_cents ?? 0),
                'cantidad' => (int) ($deudasKpi->mora_30_plus_count ?? 0),
                'color' => '#dc2626',
            ],
        ];

        $topMorosos = Deuda::query()
            ->join('clientes', 'clientes.id', '=', 'deudas.cliente_id')
            ->whereIn('deudas.estado', [$pendiente, $parcial, $enVerificacion])
            ->whereDate('deudas.vencimiento', '<', $todayDate)
            ->selectRaw(
                'clientes.id as cliente_id,
                clientes.nombre_completo,
                clientes.telefono,
                count(deudas.id) as cuotas_vencidas,
                coalesce(sum(deudas.saldo_pendiente_cents), 0) as deuda_vencida_cents'
            )
            ->groupBy('clientes.id', 'clientes.nombre_completo', 'clientes.telefono')
            ->orderByDesc('deuda_vencida_cents')
            ->limit(5)
            ->get()
            ->map(fn ($row): array => [
                'cliente_id' => (int) $row->cliente_id,
                'nombre_completo' => (string) $row->nombre_completo,
                'telefono' => $row->telefono,
                'cuotas_vencidas' => (int) $row->cuotas_vencidas,
                'deuda_vencida_cents' => (int) $row->deuda_vencida_cents,
            ]);

        $dailyTotals = $this->aggregateDailyPayments($startOf14Days, $tz);

        $serieDiaria = [];
        for ($i = 13; $i >= 0; $i--) {
            $day = $now->subDays($i);
            $dayKey = $day->format('Y-m-d');
            $bucket = $dailyTotals[$dayKey] ?? ['monto_cents' => 0, 'cantidad' => 0];

            $serieDiaria[] = [
                'fecha' => $dayKey,
                'etiqueta' => $day->format('d/m'),
                'monto_cents' => $bucket['monto_cents'],
                'cantidad' => $bucket['cantidad'],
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
                'fecha_pago' => $pago->fecha_pago->setTimezone($tz)->toIso8601String(),
            ]);

        $totalesPorCuenta = PagoRecibido::query()
            ->selectRaw(
                'cuenta_receptora_id,
                coalesce(sum(case when fecha_pago >= ? then monto_cents else 0 end), 0) as total_hoy_cents,
                coalesce(sum(monto_cents), 0) as total_mes_cents,
                count(*) as cantidad_mes',
                [$startOfToday]
            )
            ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
            ->where('fecha_pago', '>=', $startOfMonth)
            ->groupBy('cuenta_receptora_id')
            ->get()
            ->keyBy('cuenta_receptora_id');

        $cuentas = CuentaReceptora::query()
            ->where('activo', true)
            ->orderBy('nombre')
            ->get(['id', 'nombre', 'proveedor', 'identificador'])
            ->map(function (CuentaReceptora $cuenta) use ($totalesPorCuenta): array {
                $stats = $totalesPorCuenta->get($cuenta->id);

                return [
                    'id' => $cuenta->id,
                    'nombre' => $cuenta->nombre,
                    'proveedor' => $cuenta->proveedor,
                    'identificador' => $cuenta->identificador,
                    'total_hoy_cents' => (int) ($stats->total_hoy_cents ?? 0),
                    'total_mes_cents' => (int) ($stats->total_mes_cents ?? 0),
                    'cantidad_mes' => (int) ($stats->cantidad_mes ?? 0),
                ];
            });

        $dispositivos = Dispositivo::query()
            ->with('cuentaReceptora:id,nombre')
            ->orderBy('nombre')
            ->get()
            ->map(function (Dispositivo $dispositivo) use ($now, $tz): array {
                $ultimoPing = $dispositivo->ultimo_ping_at?->setTimezone($tz);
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

        $pendienteCents = (int) ($deudasKpi->pendiente_cobro_cents ?? 0);
        $vencidoCents = (int) ($deudasKpi->vencido_cents ?? 0);
        $morosidadPct = $pendienteCents > 0 ? (int) round(($vencidoCents / $pendienteCents) * 100) : 0;

        return Inertia::render('Dashboard/Index', [
            'kpis' => [
                'cobrado_mes_cents' => (int) ($pagosKpi->cobrado_mes_cents ?? 0),
                'cobrado_mes_anterior_cents' => (int) ($pagosKpi->cobrado_mes_anterior_cents ?? 0),
                'pendiente_cobro_cents' => $pendienteCents,
                'vencido_cents' => $vencidoCents,
                'morosidad_pct' => $morosidadPct,
                'por_revisar_count' => (int) ($pagosKpi->por_revisar_count ?? 0),
                'conciliado_hoy_cents' => (int) ($pagosKpi->conciliado_hoy_cents ?? 0),
                'pagos_mes_count' => (int) ($pagosKpi->pagos_mes_count ?? 0),
                'auto_conciliados_mes_count' => (int) ($pagosKpi->auto_conciliados_mes_count ?? 0),
                'vencidas_count' => (int) ($deudasKpi->vencidas_count ?? 0),
            ],
            'aging' => $aging,
            'topMorosos' => $topMorosos,
            'serieDiaria' => $serieDiaria,
            'ultimosPagos' => $ultimosPagos,
            'cuentas' => $cuentas,
            'dispositivos' => $dispositivos,
        ]);
    }

    private function aggregateDailyPayments(CarbonImmutable $startOf14Days, string $tz): array
    {
        if (DB::getDriverName() === 'pgsql') {
            $rows = PagoRecibido::query()
                ->selectRaw(
                    "to_char(fecha_pago at time zone 'America/Lima', 'YYYY-MM-DD') as dia,
                    coalesce(sum(monto_cents), 0) as monto_cents,
                    count(*) as cantidad"
                )
                ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
                ->where('fecha_pago', '>=', $startOf14Days)
                ->groupBy('dia')
                ->get();

            $result = [];
            foreach ($rows as $row) {
                $result[(string) $row->dia] = [
                    'monto_cents' => (int) $row->monto_cents,
                    'cantidad' => (int) $row->cantidad,
                ];
            }

            return $result;
        }

        $result = [];
        PagoRecibido::query()
            ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
            ->where('fecha_pago', '>=', $startOf14Days)
            ->select(['monto_cents', 'fecha_pago'])
            ->cursor()
            ->each(function (PagoRecibido $pago) use (&$result, $tz): void {
                $dayKey = $pago->fecha_pago->setTimezone($tz)->format('Y-m-d');
                if (! isset($result[$dayKey])) {
                    $result[$dayKey] = ['monto_cents' => 0, 'cantidad' => 0];
                }
                $result[$dayKey]['monto_cents'] += (int) ($pago->monto_cents ?? 0);
                $result[$dayKey]['cantidad']++;
            });

        return $result;
    }
}

<?php

namespace App\Services\Reports;

use App\Enums\DeudaEstado;
use App\Enums\PagoEstado;
use App\Models\AuditoriaEvento;
use App\Models\CuentaReceptora;
use App\Models\Deuda;
use App\Models\PagoRecibido;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class ReportService
{
    public function buildData(
        string $desde,
        string $hasta,
        ?string $cuentaId = null,
        ?string $estadoPago = null,
    ): array {
        $tz = 'America/Lima';
        $inicio = CarbonImmutable::parse($desde, $tz)->startOfDay();
        $fin = CarbonImmutable::parse($hasta, $tz)->endOfDay();
        $hoy = CarbonImmutable::now($tz)->startOfDay();
        $hoyDate = $hoy->format('Y-m-d');

        $resumen = $this->computeSummary($inicio, $fin, $hoyDate, $cuentaId, $estadoPago);
        $cuentas = CuentaReceptora::query()
            ->orderBy('nombre')
            ->get(['id', 'nombre', 'proveedor']);
        $porCuenta = $this->computePorCuenta($inicio, $fin, $cuentaId, $estadoPago, $cuentas);

        $pagosPaginator = $this->basePagosQuery($inicio, $fin, $cuentaId, $estadoPago)
            ->with(['cuentaReceptora:id,nombre,proveedor', 'deuda.cliente:id,nombre_completo,documento'])
            ->orderByDesc('fecha_pago')
            ->orderByDesc('id')
            ->paginate(25, ['*'], 'pagos_page')
            ->withQueryString()
            ->through(fn (PagoRecibido $pago): array => [
                'id' => $pago->id,
                'fecha_pago' => $pago->fecha_pago->setTimezone($tz)->format('Y-m-d H:i'),
                'pagador_raw' => $pago->pagador_raw ?? 'Sin identificar',
                'cliente_nombre' => $pago->deuda?->cliente?->nombre_completo ?? '-',
                'cliente_documento' => $pago->deuda?->cliente?->documento ?? '-',
                'concepto' => $pago->deuda?->concepto ?? '-',
                'proveedor' => $pago->proveedor,
                'cuenta_nombre' => $pago->cuentaReceptora?->nombre ?? 'Sin cuenta',
                'monto_cents' => (int) ($pago->monto_cents ?? 0),
                'estado' => $pago->estado->value,
                'motivo_revision' => $pago->motivo_revision?->value ?? '-',
            ]);

        $deudasPaginator = $this->baseDeudasQuery($inicio, $fin)
            ->with('cliente:id,nombre_completo,documento,telefono')
            ->orderBy('vencimiento')
            ->orderByDesc('id')
            ->paginate(25, ['*'], 'deudas_page')
            ->withQueryString()
            ->through(function (Deuda $deuda) use ($hoy): array {
                $isOpen = in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::EnVerificacion], true);
                $diasAtraso = $isOpen && $deuda->vencimiento->lt($hoy)
                    ? (int) $deuda->vencimiento->diffInDays($hoy)
                    : 0;

                return [
                    'id' => $deuda->id,
                    'cliente_nombre' => $deuda->cliente?->nombre_completo ?? 'Sin cliente',
                    'cliente_documento' => $deuda->cliente?->documento ?? '-',
                    'cliente_telefono' => $deuda->cliente?->telefono ?? '-',
                    'concepto' => $deuda->concepto,
                    'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                    'dias_atraso' => $diasAtraso,
                    'estado' => $deuda->estado->value,
                    'monto_cents' => (int) $deuda->monto_cents,
                ];
            });

        return [
            'filtros' => [
                'desde' => $inicio->format('Y-m-d'),
                'hasta' => $fin->format('Y-m-d'),
                'cuenta_id' => $cuentaId,
                'estado_pago' => $estadoPago ?? 'todos',
            ],
            'resumen' => $resumen,
            'porCuenta' => $porCuenta,
            'cuentas' => $cuentas,
            'pagos' => $pagosPaginator,
            'deudas' => $deudasPaginator,
            'cierreDiario' => $this->buildCierreDiario($fin->format('Y-m-d')),
            'aging' => $this->buildAgingReport(),
            'forecast30d' => $this->buildCashflowForecast30d(),
        ];
    }

    public function buildAgingReport(): array
    {
        $today = CarbonImmutable::now('America/Lima')->startOfDay();
        $openStates = [DeudaEstado::Pendiente->value, DeudaEstado::ParcialmentePagada->value, DeudaEstado::EnVerificacion->value];

        $buckets = [
            'al_dia' => ['key' => 'al_dia', 'label' => 'Al día', 'count' => 0, 'total_cents' => 0],
            'd1_30' => ['key' => 'd1_30', 'label' => '1 a 30 días', 'count' => 0, 'total_cents' => 0],
            'd31_60' => ['key' => 'd31_60', 'label' => '31 a 60 días', 'count' => 0, 'total_cents' => 0],
            'd61_90' => ['key' => 'd61_90', 'label' => '61 a 90 días', 'count' => 0, 'total_cents' => 0],
            'd90_mas' => ['key' => 'd90_mas', 'label' => 'Más de 90 días', 'count' => 0, 'total_cents' => 0],
        ];

        $deudas = Deuda::query()
            ->whereIn('estado', $openStates)
            ->get(['vencimiento', 'monto_cents', 'saldo_pendiente_cents']);

        foreach ($deudas as $deuda) {
            $saldo = $deuda->saldo_pendiente_cents > 0 ? $deuda->saldo_pendiente_cents : $deuda->monto_cents;
            $dias = $deuda->vencimiento->lt($today) ? (int) $deuda->vencimiento->diffInDays($today) : 0;

            $key = match (true) {
                $dias === 0 => 'al_dia',
                $dias <= 30 => 'd1_30',
                $dias <= 60 => 'd31_60',
                $dias <= 90 => 'd61_90',
                default => 'd90_mas',
            };

            $buckets[$key]['count']++;
            $buckets[$key]['total_cents'] += $saldo;
        }

        $totalCents = array_sum(array_column($buckets, 'total_cents'));

        return [
            'total_cents' => (int) $totalCents,
            'tramos' => array_values($buckets),
        ];
    }

    public function buildCashflowForecast30d(): array
    {
        $today = CarbonImmutable::now('America/Lima')->startOfDay();
        $horizon = $today->addDays(30);
        $openStates = [DeudaEstado::Pendiente->value, DeudaEstado::ParcialmentePagada->value];

        $cuotasCents = (int) Deuda::query()
            ->whereIn('estado', $openStates)
            ->whereBetween('vencimiento', [$today->toDateString(), $horizon->toDateString()])
            ->sum('saldo_pendiente_cents');

        $cuotasCount = Deuda::query()
            ->whereIn('estado', $openStates)
            ->whereBetween('vencimiento', [$today->toDateString(), $horizon->toDateString()])
            ->count();

        $suscripciones = \App\Models\Suscripcion::query()
            ->with('plan:id,monto_cents')
            ->where('estado', 'activa')
            ->whereBetween('proximo_vencimiento', [$today->toDateString(), $horizon->toDateString()])
            ->get();

        $recurrenteCents = 0;
        foreach ($suscripciones as $sub) {
            $recurrenteCents += (int) ($sub->monto_personalizado_cents ?? $sub->plan?->monto_cents ?? 0);
        }

        return [
            'desde' => $today->format('Y-m-d'),
            'hasta' => $horizon->format('Y-m-d'),
            'cuotas_proximas_cents' => $cuotasCents,
            'cuotas_proximas_count' => $cuotasCount,
            'suscripciones_proximas_cents' => $recurrenteCents,
            'suscripciones_proximas_count' => $suscripciones->count(),
            'total_proyectado_cents' => $cuotasCents + $recurrenteCents,
        ];
    }

    public function buildCierreDiario(string $fecha): array
    {
        $tz = 'America/Lima';
        $inicio = CarbonImmutable::parse($fecha, $tz)->startOfDay();
        $fin = $inicio->endOfDay();

        $porCanal = PagoRecibido::query()
            ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
            ->whereBetween('fecha_pago', [$inicio, $fin])
            ->selectRaw('proveedor, count(*) as cantidad, coalesce(sum(monto_cents), 0) as total_cents')
            ->groupBy('proveedor')
            ->get()
            ->map(fn ($row): array => [
                'canal' => ucfirst((string) $row->proveedor),
                'origen' => 'Conciliación digital',
                'cantidad' => (int) $row->cantidad,
                'total_cents' => (int) $row->total_cents,
            ])
            ->all();

        $manualesRaw = AuditoriaEvento::query()
            ->where('evento', 'deuda.pago_manual')
            ->whereBetween('created_at', [$inicio, $fin])
            ->get(['metadata']);

        $manualBuckets = [];
        foreach ($manualesRaw as $ev) {
            $metodo = (string) ($ev->metadata['metodo'] ?? 'efectivo');
            $monto = (int) ($ev->metadata['monto_cents'] ?? 0);
            if (! isset($manualBuckets[$metodo])) {
                $manualBuckets[$metodo] = ['cantidad' => 0, 'total_cents' => 0];
            }
            $manualBuckets[$metodo]['cantidad']++;
            $manualBuckets[$metodo]['total_cents'] += $monto;
        }

        $metodoLabels = [
            'efectivo' => 'Efectivo en caja',
            'transferencia' => 'Transferencia manual',
            'yape_manual' => 'Yape manual',
            'plin_manual' => 'Plin manual',
            'saldo_favor' => 'Saldo a favor aplicado',
        ];

        $porManual = [];
        foreach ($manualBuckets as $metodo => $stats) {
            $porManual[] = [
                'canal' => $metodoLabels[$metodo] ?? ucfirst($metodo),
                'origen' => 'Caja manual',
                'cantidad' => $stats['cantidad'],
                'total_cents' => $stats['total_cents'],
            ];
        }

        $lineas = array_merge($porCanal, $porManual);
        $totalDiaCents = array_sum(array_column($lineas, 'total_cents'));
        $totalOperaciones = array_sum(array_column($lineas, 'cantidad'));

        return [
            'fecha' => $inicio->format('Y-m-d'),
            'total_cents' => (int) $totalDiaCents,
            'operaciones_count' => (int) $totalOperaciones,
            'lineas' => $lineas,
        ];
    }

    public function exportCierreDiarioExcel(string $fecha): StreamedResponse
    {
        $cierre = $this->buildCierreDiario($fecha);
        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Cierre diario');
        $sheet->fromArray([
            ['Kobra - Cierre de caja diario'],
            ['Fecha', $cierre['fecha']],
            ['Total recaudado', MoneyParser::formatCents($cierre['total_cents'])],
            ['Operaciones', $cierre['operaciones_count']],
            [''],
            ['Canal / Método', 'Origen', 'Operaciones', 'Total (S/)'],
        ], null, 'A1');

        $row = 7;
        foreach ($cierre['lineas'] as $linea) {
            $sheet->fromArray([
                $linea['canal'],
                $linea['origen'],
                $linea['cantidad'],
                $this->centsToDecimalString($linea['total_cents']),
            ], null, 'A'.$row);
            $row++;
        }

        $this->styleHeaderRow($sheet, 'A6:D6');
        $this->autoSizeColumns($sheet, ['A', 'B', 'C', 'D']);

        return $this->streamSpreadsheet($spreadsheet, 'cierre-caja-'.$cierre['fecha'].'.xlsx');
    }

    public function exportCobranzasExcel(
        string $desde,
        string $hasta,
        ?string $cuentaId = null,
        ?string $estadoPago = null,
    ): StreamedResponse {
        $tz = 'America/Lima';
        $inicio = CarbonImmutable::parse($desde, $tz)->startOfDay();
        $fin = CarbonImmutable::parse($hasta, $tz)->endOfDay();
        $hoyDate = CarbonImmutable::now($tz)->startOfDay()->format('Y-m-d');

        $resumen = $this->computeSummary($inicio, $fin, $hoyDate, $cuentaId, $estadoPago);
        $cuentas = CuentaReceptora::query()->orderBy('nombre')->get(['id', 'nombre', 'proveedor']);
        $porCuenta = $this->computePorCuenta($inicio, $fin, $cuentaId, $estadoPago, $cuentas);

        $spreadsheet = new Spreadsheet;
        $summarySheet = $spreadsheet->getActiveSheet();
        $summarySheet->setTitle('Resumen');
        $summarySheet->fromArray([
            ['Reporte de cobranzas'],
            ['Periodo', $inicio->format('Y-m-d').' al '.$fin->format('Y-m-d')],
            [''],
            ['Indicador', 'Valor'],
            ['Total cobrado', MoneyParser::formatCents($resumen['cobrado_cents'])],
            ['Pagos conciliados', $resumen['pagos_conciliados_count']],
            ['Conciliacion automatica', $resumen['pagos_auto_count']],
            ['Conciliacion manual', $resumen['pagos_manual_count']],
            ['En revision', MoneyParser::formatCents($resumen['en_revision_cents'])],
            ['Ignorados', MoneyParser::formatCents($resumen['ignorado_cents'])],
            [''],
            ['Cuenta receptora', 'Proveedor', 'Cantidad', 'Total cobrado'],
        ], null, 'A1');

        $rowIndex = 13;
        foreach ($porCuenta as $cuenta) {
            $summarySheet->fromArray([
                $cuenta['nombre'],
                ucfirst($cuenta['proveedor']),
                $cuenta['cantidad'],
                MoneyParser::formatCents($cuenta['cobrado_cents']),
            ], null, 'A'.$rowIndex);
            $rowIndex++;
        }

        $this->styleHeaderRow($summarySheet, 'A4:B4');
        $this->styleHeaderRow($summarySheet, 'A12:D12');
        $this->autoSizeColumns($summarySheet, ['A', 'B', 'C', 'D']);

        $detailSheet = $spreadsheet->createSheet();
        $detailSheet->setTitle('Cobranzas');
        $detailSheet->fromArray([
            'Fecha y hora',
            'Pagador',
            'Cliente',
            'DNI / RUC',
            'Concepto',
            'Proveedor',
            'Cuenta receptora',
            'Estado',
            'Motivo',
            'Monto (S/)',
        ], null, 'A1');

        $detailRow = 2;
        $this->basePagosQuery($inicio, $fin, $cuentaId, $estadoPago)
            ->with(['cuentaReceptora:id,nombre,proveedor', 'deuda.cliente:id,nombre_completo,documento'])
            ->orderByDesc('fecha_pago')
            ->orderByDesc('id')
            ->chunk(500, function ($chunk) use ($detailSheet, &$detailRow, $tz): void {
                foreach ($chunk as $pago) {
                    $detailSheet->fromArray([
                        $pago->fecha_pago->setTimezone($tz)->format('Y-m-d H:i'),
                        $pago->pagador_raw ?? 'Sin identificar',
                        $pago->deuda?->cliente?->nombre_completo ?? '-',
                        $pago->deuda?->cliente?->documento ?? '-',
                        $pago->deuda?->concepto ?? '-',
                        ucfirst($pago->proveedor),
                        $pago->cuentaReceptora?->nombre ?? 'Sin cuenta',
                        $this->formatPagoEstado($pago->estado->value),
                        $pago->motivo_revision?->value ?? '-',
                        $this->centsToDecimalString((int) ($pago->monto_cents ?? 0)),
                    ], null, 'A'.$detailRow);
                    $detailRow++;
                }
            });

        $this->styleHeaderRow($detailSheet, 'A1:J1');
        $this->autoSizeColumns($detailSheet, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);

        $filename = 'reporte-cobranzas-'.$inicio->format('Y-m-d').'-a-'.$fin->format('Y-m-d').'.xlsx';

        return $this->streamSpreadsheet($spreadsheet, $filename);
    }

    public function exportDeudasExcel(string $desde, string $hasta): StreamedResponse
    {
        $tz = 'America/Lima';
        $inicio = CarbonImmutable::parse($desde, $tz)->startOfDay();
        $fin = CarbonImmutable::parse($hasta, $tz)->endOfDay();
        $hoy = CarbonImmutable::now($tz)->startOfDay();

        $resumen = $this->computeSummary($inicio, $fin, $hoy->format('Y-m-d'));

        $spreadsheet = new Spreadsheet;
        $summarySheet = $spreadsheet->getActiveSheet();
        $summarySheet->setTitle('Resumen');
        $summarySheet->fromArray([
            ['Reporte de deudas y morosidad'],
            ['Periodo de vencimiento', $inicio->format('Y-m-d').' al '.$fin->format('Y-m-d')],
            [''],
            ['Indicador', 'Valor'],
            ['Total pendiente', MoneyParser::formatCents($resumen['pendiente_cents'])],
            ['Total vencido', MoneyParser::formatCents($resumen['vencido_cents'])],
            ['Cuotas totales', $resumen['deudas_total_count']],
            ['Cuotas pendientes', $resumen['deudas_pendientes_count']],
            ['Cuotas vencidas', $resumen['deudas_vencidas_count']],
            ['Tasa de recaudacion', $resumen['tasa_recaudacion'].'%'],
        ], null, 'A1');

        $this->styleHeaderRow($summarySheet, 'A4:B4');
        $this->autoSizeColumns($summarySheet, ['A', 'B']);

        $detailSheet = $spreadsheet->createSheet();
        $detailSheet->setTitle('Deudas');
        $detailSheet->fromArray([
            'Cliente',
            'DNI / RUC',
            'Telefono',
            'Concepto',
            'Vencimiento',
            'Dias de atraso',
            'Estado',
            'Monto (S/)',
        ], null, 'A1');

        $detailRow = 2;
        $this->baseDeudasQuery($inicio, $fin)
            ->with('cliente:id,nombre_completo,documento,telefono')
            ->orderBy('vencimiento')
            ->orderByDesc('id')
            ->chunk(500, function ($chunk) use ($detailSheet, &$detailRow, $hoy): void {
                foreach ($chunk as $deuda) {
                    $isOpen = in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::EnVerificacion], true);
                    $diasAtraso = $isOpen && $deuda->vencimiento->lt($hoy)
                        ? (int) $deuda->vencimiento->diffInDays($hoy)
                        : 0;

                    $detailSheet->fromArray([
                        $deuda->cliente?->nombre_completo ?? 'Sin cliente',
                        $deuda->cliente?->documento ?? '-',
                        $deuda->cliente?->telefono ?? '-',
                        $deuda->concepto,
                        $deuda->vencimiento->format('Y-m-d'),
                        $diasAtraso,
                        $this->formatDeudaEstado($deuda->estado->value, $diasAtraso),
                        $this->centsToDecimalString((int) $deuda->monto_cents),
                    ], null, 'A'.$detailRow);
                    $detailRow++;
                }
            });

        $this->styleHeaderRow($detailSheet, 'A1:H1');
        $this->autoSizeColumns($detailSheet, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);

        $filename = 'reporte-deudas-'.$inicio->format('Y-m-d').'-a-'.$fin->format('Y-m-d').'.xlsx';

        return $this->streamSpreadsheet($spreadsheet, $filename);
    }

    private function basePagosQuery(
        CarbonImmutable $inicio,
        CarbonImmutable $fin,
        ?string $cuentaId = null,
        ?string $estadoPago = null,
    ): Builder {
        return PagoRecibido::query()
            ->whereBetween('fecha_pago', [$inicio, $fin])
            ->when($cuentaId !== null, fn (Builder $query) => $query->where('cuenta_receptora_id', $cuentaId))
            ->when(
                $estadoPago !== null && $estadoPago !== '' && $estadoPago !== 'todos',
                fn (Builder $query) => $query->where('estado', $estadoPago)
            );
    }

    private function baseDeudasQuery(CarbonImmutable $inicio, CarbonImmutable $fin): Builder
    {
        return Deuda::query()
            ->whereBetween('vencimiento', [$inicio->format('Y-m-d'), $fin->format('Y-m-d')]);
    }

    private function computeSummary(
        CarbonImmutable $inicio,
        CarbonImmutable $fin,
        string $hoyDate,
        ?string $cuentaId = null,
        ?string $estadoPago = null,
    ): array {
        $auto = PagoEstado::AutoConciliado->value;
        $asignado = PagoEstado::Asignado->value;
        $enRevision = PagoEstado::EnRevision->value;
        $ignorado = PagoEstado::Ignorado->value;

        $pagosAgg = $this->basePagosQuery($inicio, $fin, $cuentaId, $estadoPago)
            ->selectRaw(
                'count(*) as pagos_total_count,
                coalesce(sum(case when estado in (?, ?) then monto_cents else 0 end), 0) as cobrado_cents,
                coalesce(sum(case when estado = ? then monto_cents else 0 end), 0) as en_revision_cents,
                coalesce(sum(case when estado = ? then monto_cents else 0 end), 0) as ignorado_cents,
                sum(case when estado in (?, ?) then 1 else 0 end) as pagos_conciliados_count,
                sum(case when estado = ? then 1 else 0 end) as pagos_auto_count,
                sum(case when estado = ? then 1 else 0 end) as pagos_manual_count,
                sum(case when estado = ? then 1 else 0 end) as pagos_revision_count',
                [$auto, $asignado, $enRevision, $ignorado, $auto, $asignado, $auto, $asignado, $enRevision]
            )
            ->first();

        $pendiente = DeudaEstado::Pendiente->value;
        $enVerificacion = DeudaEstado::EnVerificacion->value;
        $pagada = DeudaEstado::Pagada->value;

        $deudasAgg = $this->baseDeudasQuery($inicio, $fin)
            ->selectRaw(
                'count(*) as deudas_total_count,
                coalesce(sum(monto_cents), 0) as deudas_total_cents,
                coalesce(sum(case when estado = ? then monto_cents else 0 end), 0) as deudas_pagadas_cents,
                coalesce(sum(case when estado in (?, ?) then monto_cents else 0 end), 0) as pendiente_cents,
                coalesce(sum(case when estado in (?, ?) and vencimiento < ? then monto_cents else 0 end), 0) as vencido_cents,
                sum(case when estado in (?, ?) then 1 else 0 end) as deudas_pendientes_count,
                sum(case when estado in (?, ?) and vencimiento < ? then 1 else 0 end) as deudas_vencidas_count',
                [
                    $pagada,
                    $pendiente, $enVerificacion,
                    $pendiente, $enVerificacion, $hoyDate,
                    $pendiente, $enVerificacion,
                    $pendiente, $enVerificacion, $hoyDate,
                ]
            )
            ->first();

        $deudasTotalCents = (int) ($deudasAgg->deudas_total_cents ?? 0);
        $deudasPagadasCents = (int) ($deudasAgg->deudas_pagadas_cents ?? 0);
        $tasaRecaudacion = $deudasTotalCents > 0
            ? (int) round(($deudasPagadasCents / $deudasTotalCents) * 100)
            : 0;

        return [
            'cobrado_cents' => (int) ($pagosAgg->cobrado_cents ?? 0),
            'en_revision_cents' => (int) ($pagosAgg->en_revision_cents ?? 0),
            'ignorado_cents' => (int) ($pagosAgg->ignorado_cents ?? 0),
            'pendiente_cents' => (int) ($deudasAgg->pendiente_cents ?? 0),
            'vencido_cents' => (int) ($deudasAgg->vencido_cents ?? 0),
            'pagos_total_count' => (int) ($pagosAgg->pagos_total_count ?? 0),
            'pagos_conciliados_count' => (int) ($pagosAgg->pagos_conciliados_count ?? 0),
            'pagos_auto_count' => (int) ($pagosAgg->pagos_auto_count ?? 0),
            'pagos_manual_count' => (int) ($pagosAgg->pagos_manual_count ?? 0),
            'pagos_revision_count' => (int) ($pagosAgg->pagos_revision_count ?? 0),
            'deudas_total_count' => (int) ($deudasAgg->deudas_total_count ?? 0),
            'deudas_pendientes_count' => (int) ($deudasAgg->deudas_pendientes_count ?? 0),
            'deudas_vencidas_count' => (int) ($deudasAgg->deudas_vencidas_count ?? 0),
            'tasa_recaudacion' => $tasaRecaudacion,
        ];
    }

    private function computePorCuenta(
        CarbonImmutable $inicio,
        CarbonImmutable $fin,
        ?string $cuentaId,
        ?string $estadoPago,
        $cuentas,
    ): array {
        $stats = $this->basePagosQuery($inicio, $fin, $cuentaId, $estadoPago)
            ->whereIn('estado', [PagoEstado::AutoConciliado, PagoEstado::Asignado])
            ->selectRaw('cuenta_receptora_id, coalesce(sum(monto_cents), 0) as cobrado_cents, count(*) as cantidad')
            ->groupBy('cuenta_receptora_id')
            ->get()
            ->keyBy('cuenta_receptora_id');

        return $cuentas->map(function (CuentaReceptora $cuenta) use ($stats): array {
            $row = $stats->get($cuenta->id);

            return [
                'id' => $cuenta->id,
                'nombre' => $cuenta->nombre,
                'proveedor' => $cuenta->proveedor,
                'cobrado_cents' => (int) ($row->cobrado_cents ?? 0),
                'cantidad' => (int) ($row->cantidad ?? 0),
            ];
        })->values()->all();
    }

    private function streamSpreadsheet(Spreadsheet $spreadsheet, string $filename): StreamedResponse
    {
        return response()->streamDownload(function () use ($spreadsheet): void {
            $writer = new Xlsx($spreadsheet);
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }

    private function styleHeaderRow($sheet, string $range): void
    {
        $sheet->getStyle($range)->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => 'EA580C'],
            ],
        ]);
    }

    private function autoSizeColumns($sheet, array $columns): void
    {
        foreach ($columns as $column) {
            $sheet->getColumnDimension($column)->setAutoSize(true);
        }
    }

    private function centsToDecimalString(int $cents): string
    {
        $negative = $cents < 0;
        $absolute = abs($cents);
        $integerPart = intdiv($absolute, 100);
        $decimalPart = str_pad((string) ($absolute % 100), 2, '0', STR_PAD_LEFT);

        return ($negative ? '-' : '').$integerPart.'.'.$decimalPart;
    }

    private function formatPagoEstado(string $estado): string
    {
        return match ($estado) {
            'auto_conciliado' => 'Auto conciliado',
            'asignado' => 'Asignado',
            'ignorado' => 'Ignorado',
            default => 'En revision',
        };
    }

    private function formatDeudaEstado(string $estado, int $diasAtraso): string
    {
        if ($estado === 'pagada') {
            return 'Pagada';
        }
        if ($estado === 'en_verificacion') {
            return 'En verificacion';
        }
        if ($diasAtraso > 0) {
            return 'Vencida';
        }

        return 'Pendiente';
    }
}

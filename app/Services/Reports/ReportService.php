<?php

namespace App\Services\Reports;

use App\Enums\DeudaEstado;
use App\Enums\PagoEstado;
use App\Models\CuentaReceptora;
use App\Models\Deuda;
use App\Models\PagoRecibido;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class ReportService
{
    public function buildData(
        string $desde,
        string $hasta,
        ?int $cuentaId = null,
        ?string $estadoPago = null,
    ): array {
        $tz = 'America/Lima';
        $inicio = CarbonImmutable::parse($desde, $tz)->startOfDay();
        $fin = CarbonImmutable::parse($hasta, $tz)->endOfDay();
        $hoy = CarbonImmutable::now($tz)->startOfDay();

        $pagosQuery = PagoRecibido::query()
            ->with(['cuentaReceptora:id,nombre,proveedor', 'deuda.cliente:id,nombre_completo,documento'])
            ->whereBetween('fecha_pago', [$inicio, $fin])
            ->when($cuentaId !== null, fn ($query) => $query->where('cuenta_receptora_id', $cuentaId))
            ->when(
                $estadoPago !== null && $estadoPago !== '' && $estadoPago !== 'todos',
                fn ($query) => $query->where('estado', $estadoPago)
            )
            ->orderByDesc('fecha_pago');

        $pagos = $pagosQuery->get();

        $pagosConciliados = $pagos->filter(
            fn (PagoRecibido $pago): bool => in_array($pago->estado, [PagoEstado::AutoConciliado, PagoEstado::Asignado], true)
        );
        $pagosAuto = $pagos->filter(
            fn (PagoRecibido $pago): bool => $pago->estado === PagoEstado::AutoConciliado
        );
        $pagosManual = $pagos->filter(
            fn (PagoRecibido $pago): bool => $pago->estado === PagoEstado::Asignado
        );
        $pagosRevision = $pagos->filter(
            fn (PagoRecibido $pago): bool => $pago->estado === PagoEstado::EnRevision
        );
        $pagosIgnorados = $pagos->filter(
            fn (PagoRecibido $pago): bool => $pago->estado === PagoEstado::Ignorado
        );

        $cobradoCents = (int) $pagosConciliados->sum('monto_cents');
        $enRevisionCents = (int) $pagosRevision->sum('monto_cents');
        $ignoradoCents = (int) $pagosIgnorados->sum('monto_cents');

        $deudas = Deuda::query()
            ->with('cliente:id,nombre_completo,documento,telefono')
            ->whereBetween('vencimiento', [$inicio->format('Y-m-d'), $fin->format('Y-m-d')])
            ->orderBy('vencimiento')
            ->get();

        $deudasPendientes = $deudas->filter(
            fn (Deuda $deuda): bool => in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::EnVerificacion], true)
        );
        $deudasVencidas = $deudasPendientes->filter(
            fn (Deuda $deuda): bool => $deuda->vencimiento->lt($hoy)
        );
        $deudasPagadas = $deudas->filter(
            fn (Deuda $deuda): bool => $deuda->estado === DeudaEstado::Pagada
        );

        $pendienteCents = (int) $deudasPendientes->sum('monto_cents');
        $vencidoCents = (int) $deudasVencidas->sum('monto_cents');
        $deudasTotalCents = (int) $deudas->sum('monto_cents');
        $deudasPagadasCents = (int) $deudasPagadas->sum('monto_cents');
        $tasaRecaudacion = $deudasTotalCents > 0
            ? (int) round(($deudasPagadasCents / $deudasTotalCents) * 100)
            : 0;

        $cuentas = CuentaReceptora::query()
            ->orderBy('nombre')
            ->get(['id', 'nombre', 'proveedor']);

        $porCuenta = $cuentas->map(function (CuentaReceptora $cuenta) use ($pagosConciliados): array {
            $subset = $pagosConciliados->where('cuenta_receptora_id', $cuenta->id);

            return [
                'id' => $cuenta->id,
                'nombre' => $cuenta->nombre,
                'proveedor' => $cuenta->proveedor,
                'cobrado_cents' => (int) $subset->sum('monto_cents'),
                'cantidad' => $subset->count(),
            ];
        })->values()->all();

        $pagosRows = $pagos->map(fn (PagoRecibido $pago): array => [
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
        ])->values()->all();

        $deudasRows = $deudas->map(function (Deuda $deuda) use ($hoy): array {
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
        })->values()->all();

        return [
            'filtros' => [
                'desde' => $inicio->format('Y-m-d'),
                'hasta' => $fin->format('Y-m-d'),
                'cuenta_id' => $cuentaId,
                'estado_pago' => $estadoPago ?? 'todos',
            ],
            'resumen' => [
                'cobrado_cents' => $cobradoCents,
                'en_revision_cents' => $enRevisionCents,
                'ignorado_cents' => $ignoradoCents,
                'pendiente_cents' => $pendienteCents,
                'vencido_cents' => $vencidoCents,
                'pagos_total_count' => $pagos->count(),
                'pagos_conciliados_count' => $pagosConciliados->count(),
                'pagos_auto_count' => $pagosAuto->count(),
                'pagos_manual_count' => $pagosManual->count(),
                'pagos_revision_count' => $pagosRevision->count(),
                'deudas_total_count' => $deudas->count(),
                'deudas_pendientes_count' => $deudasPendientes->count(),
                'deudas_vencidas_count' => $deudasVencidas->count(),
                'tasa_recaudacion' => $tasaRecaudacion,
            ],
            'porCuenta' => $porCuenta,
            'cuentas' => $cuentas,
            'pagos' => $pagosRows,
            'deudas' => $deudasRows,
        ];
    }

    public function exportCobranzasExcel(
        string $desde,
        string $hasta,
        ?int $cuentaId = null,
        ?string $estadoPago = null,
    ): StreamedResponse {
        $data = $this->buildData($desde, $hasta, $cuentaId, $estadoPago);
        $spreadsheet = new Spreadsheet;

        $summarySheet = $spreadsheet->getActiveSheet();
        $summarySheet->setTitle('Resumen');
        $summarySheet->fromArray([
            ['Reporte de cobranzas'],
            ['Periodo', $data['filtros']['desde'].' al '.$data['filtros']['hasta']],
            [''],
            ['Indicador', 'Valor'],
            ['Total cobrado', MoneyParser::formatCents($data['resumen']['cobrado_cents'])],
            ['Pagos conciliados', $data['resumen']['pagos_conciliados_count']],
            ['Conciliacion automatica', $data['resumen']['pagos_auto_count']],
            ['Conciliacion manual', $data['resumen']['pagos_manual_count']],
            ['En revision', MoneyParser::formatCents($data['resumen']['en_revision_cents'])],
            ['Ignorados', MoneyParser::formatCents($data['resumen']['ignorado_cents'])],
            [''],
            ['Cuenta receptora', 'Proveedor', 'Cantidad', 'Total cobrado'],
        ], null, 'A1');

        $rowIndex = 13;
        foreach ($data['porCuenta'] as $cuenta) {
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
        foreach ($data['pagos'] as $pago) {
            $detailSheet->fromArray([
                $pago['fecha_pago'],
                $pago['pagador_raw'],
                $pago['cliente_nombre'],
                $pago['cliente_documento'],
                $pago['concepto'],
                ucfirst($pago['proveedor']),
                $pago['cuenta_nombre'],
                $this->formatPagoEstado($pago['estado']),
                $pago['motivo_revision'],
                $this->centsToDecimalString($pago['monto_cents']),
            ], null, 'A'.$detailRow);
            $detailRow++;
        }

        $this->styleHeaderRow($detailSheet, 'A1:J1');
        $this->autoSizeColumns($detailSheet, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);

        $filename = 'reporte-cobranzas-'.$data['filtros']['desde'].'-a-'.$data['filtros']['hasta'].'.xlsx';

        return $this->streamSpreadsheet($spreadsheet, $filename);
    }

    public function exportDeudasExcel(string $desde, string $hasta): StreamedResponse
    {
        $data = $this->buildData($desde, $hasta);
        $spreadsheet = new Spreadsheet;

        $summarySheet = $spreadsheet->getActiveSheet();
        $summarySheet->setTitle('Resumen');
        $summarySheet->fromArray([
            ['Reporte de deudas y morosidad'],
            ['Periodo de vencimiento', $data['filtros']['desde'].' al '.$data['filtros']['hasta']],
            [''],
            ['Indicador', 'Valor'],
            ['Total pendiente', MoneyParser::formatCents($data['resumen']['pendiente_cents'])],
            ['Total vencido', MoneyParser::formatCents($data['resumen']['vencido_cents'])],
            ['Cuotas totales', $data['resumen']['deudas_total_count']],
            ['Cuotas pendientes', $data['resumen']['deudas_pendientes_count']],
            ['Cuotas vencidas', $data['resumen']['deudas_vencidas_count']],
            ['Tasa de recaudacion', $data['resumen']['tasa_recaudacion'].'%'],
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
        foreach ($data['deudas'] as $deuda) {
            $detailSheet->fromArray([
                $deuda['cliente_nombre'],
                $deuda['cliente_documento'],
                $deuda['cliente_telefono'],
                $deuda['concepto'],
                $deuda['vencimiento'],
                $deuda['dias_atraso'],
                $this->formatDeudaEstado($deuda['estado'], $deuda['dias_atraso']),
                $this->centsToDecimalString($deuda['monto_cents']),
            ], null, 'A'.$detailRow);
            $detailRow++;
        }

        $this->styleHeaderRow($detailSheet, 'A1:H1');
        $this->autoSizeColumns($detailSheet, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);

        $filename = 'reporte-deudas-'.$data['filtros']['desde'].'-a-'.$data['filtros']['hasta'].'.xlsx';

        return $this->streamSpreadsheet($spreadsheet, $filename);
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

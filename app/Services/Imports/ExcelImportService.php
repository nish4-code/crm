<?php

namespace App\Services\Imports;

use App\Enums\DeudaEstado;
use App\Models\Cliente;
use App\Models\ClienteAlias;
use App\Models\Deuda;
use App\Services\Reconciliation\AliasNormalizer;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use InvalidArgumentException;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Shared\Date as SpreadsheetDate;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

final class ExcelImportService
{
    public function __construct(
        private readonly AliasNormalizer $normalizer,
    ) {}

    public function generateClientesTemplate(): StreamedResponse
    {
        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Clientes');
        $sheet->fromArray([
            ['nombre_completo', 'documento', 'telefono', 'alias', 'notas'],
            ['Juan Carlos Perez', '45891234', '987654321', 'Juan Car*; J Perez*', 'Plan fibra 100 Mbps'],
        ], null, 'A1');

        $this->styleTemplate($sheet, 'A1:E1', ['A', 'B', 'C', 'D', 'E']);

        return $this->streamSpreadsheet($spreadsheet, 'plantilla-clientes.xlsx');
    }

    public function generateDeudasTemplate(): StreamedResponse
    {
        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Deudas');
        $sheet->fromArray([
            ['documento_cliente', 'nombre_cliente', 'concepto', 'monto_soles', 'vencimiento'],
            ['45891234', 'Juan Carlos Perez', 'Mensualidad enero 2027', '70.00', '2027-01-25'],
        ], null, 'A1');

        $this->styleTemplate($sheet, 'A1:E1', ['A', 'B', 'C', 'D', 'E']);

        return $this->streamSpreadsheet($spreadsheet, 'plantilla-deudas.xlsx');
    }

    public function importClientes(UploadedFile $file, string $empresaId, string $userId): array
    {
        $rows = $this->readRows($file);

        if (count($rows) < 2) {
            return [
                'tipo' => 'clientes',
                'creados' => 0,
                'actualizados' => 0,
                'aliases_creados' => 0,
                'errores' => ['El archivo no contiene filas de datos.'],
            ];
        }

        $headerMap = $this->buildHeaderMap($rows[0]);
        $nombreCol = $this->findColumn($headerMap, ['nombre_completo', 'nombre', 'cliente']);
        $docCol = $this->findColumn($headerMap, ['documento', 'dni', 'ruc', 'dni_ruc']);
        $telCol = $this->findColumn($headerMap, ['telefono', 'celular', 'whatsapp']);
        $aliasCol = $this->findColumn($headerMap, ['alias', 'alias_yape', 'alias_pagador']);
        $notasCol = $this->findColumn($headerMap, ['notas', 'observaciones']);

        if ($nombreCol === null) {
            return [
                'tipo' => 'clientes',
                'creados' => 0,
                'actualizados' => 0,
                'aliases_creados' => 0,
                'errores' => ['Falta la columna obligatoria "nombre_completo" o "nombre".'],
            ];
        }

        $creados = 0;
        $actualizados = 0;
        $aliasesCreados = 0;
        $errores = [];

        foreach (array_slice($rows, 1) as $index => $row) {
            $lineNumber = $index + 2;
            $nombre = $this->cellString($row, $nombreCol);
            $documento = $this->cellString($row, $docCol);
            $telefono = $this->cellString($row, $telCol);
            $aliasRaw = $this->cellString($row, $aliasCol);
            $notas = $this->cellString($row, $notasCol);

            if ($nombre === '' && $documento === '' && $telefono === '' && $aliasRaw === '') {
                continue;
            }

            if ($nombre === '') {
                $errores[] = "Fila {$lineNumber}: el nombre del cliente es obligatorio.";
                continue;
            }

            $existing = null;
            if ($documento !== '') {
                $existing = Cliente::query()
                    ->where('empresa_id', $empresaId)
                    ->where('documento', $documento)
                    ->first();
            }

            if ($existing === null) {
                $existing = Cliente::query()
                    ->where('empresa_id', $empresaId)
                    ->whereRaw('lower(nombre_completo) = ?', [mb_strtolower($nombre, 'UTF-8')])
                    ->first();
            }

            if ($existing !== null) {
                $existing->update([
                    'nombre_completo' => $nombre,
                    'documento' => $documento !== '' ? $documento : $existing->documento,
                    'telefono' => $telefono !== '' ? $telefono : $existing->telefono,
                    'notas' => $notas !== '' ? $notas : $existing->notas,
                ]);
                $cliente = $existing;
                $actualizados++;
            } else {
                $cliente = Cliente::query()->create([
                    'empresa_id' => $empresaId,
                    'nombre_completo' => $nombre,
                    'documento' => $documento !== '' ? $documento : null,
                    'telefono' => $telefono !== '' ? $telefono : null,
                    'notas' => $notas !== '' ? $notas : null,
                    'activo' => true,
                ]);
                $creados++;
            }

            if ($aliasRaw !== '') {
                $parts = preg_split('/[;,]+/', $aliasRaw) ?: [];
                foreach ($parts as $part) {
                    $cleanAlias = trim($part);
                    $normalized = $this->normalizer->normalize($cleanAlias);
                    if ($normalized === null) {
                        continue;
                    }

                    $aliasRecord = ClienteAlias::query()->firstOrCreate(
                        [
                            'empresa_id' => $empresaId,
                            'cliente_id' => $cliente->id,
                            'alias_normalizado' => $normalized,
                        ],
                        [
                            'alias_original' => $cleanAlias,
                            'origen' => 'importacion',
                            'created_by' => $userId,
                        ]
                    );

                    if ($aliasRecord->wasRecentlyCreated) {
                        $aliasesCreados++;
                    }
                }
            }
        }

        return [
            'tipo' => 'clientes',
            'creados' => $creados,
            'actualizados' => $actualizados,
            'aliases_creados' => $aliasesCreados,
            'errores' => array_slice($errores, 0, 15),
        ];
    }

    public function importDeudas(
        UploadedFile $file,
        string $empresaId,
        bool $crearClientesFaltantes = true,
    ): array {
        $rows = $this->readRows($file);

        if (count($rows) < 2) {
            return [
                'tipo' => 'deudas',
                'creadas' => 0,
                'clientes_creados' => 0,
                'monto_total_cents' => 0,
                'errores' => ['El archivo no contiene filas de datos.'],
            ];
        }

        $headerMap = $this->buildHeaderMap($rows[0]);
        $docCol = $this->findColumn($headerMap, ['documento_cliente', 'documento', 'dni', 'ruc']);
        $nombreCol = $this->findColumn($headerMap, ['nombre_cliente', 'cliente', 'nombre_completo', 'nombre']);
        $conceptoCol = $this->findColumn($headerMap, ['concepto', 'descripcion', 'detalle']);
        $montoCol = $this->findColumn($headerMap, ['monto_soles', 'monto', 'importe', 'total']);
        $vencimientoCol = $this->findColumn($headerMap, ['vencimiento', 'fecha_vencimiento', 'fecha']);

        if ($conceptoCol === null || $montoCol === null || $vencimientoCol === null) {
            return [
                'tipo' => 'deudas',
                'creadas' => 0,
                'clientes_creados' => 0,
                'monto_total_cents' => 0,
                'errores' => ['Faltan columnas obligatorias: "concepto", "monto_soles" y "vencimiento".'],
            ];
        }

        if ($docCol === null && $nombreCol === null) {
            return [
                'tipo' => 'deudas',
                'creadas' => 0,
                'clientes_creados' => 0,
                'monto_total_cents' => 0,
                'errores' => ['Debes incluir al menos la columna "documento_cliente" o "nombre_cliente".'],
            ];
        }

        $creadas = 0;
        $clientesCreados = 0;
        $montoTotalCents = 0;
        $errores = [];

        foreach (array_slice($rows, 1) as $index => $row) {
            $lineNumber = $index + 2;
            $documento = $this->cellString($row, $docCol);
            $nombre = $this->cellString($row, $nombreCol);
            $concepto = $this->cellString($row, $conceptoCol);
            $rawMonto = $row[$montoCol] ?? null;
            $rawFecha = $row[$vencimientoCol] ?? null;

            if ($documento === '' && $nombre === '' && $concepto === '' && ($rawMonto === null || trim((string) $rawMonto) === '')) {
                continue;
            }

            if ($concepto === '') {
                $errores[] = "Fila {$lineNumber}: el concepto es obligatorio.";
                continue;
            }

            $montoCents = $this->parseMontoToCents($rawMonto);
            if ($montoCents === null || $montoCents <= 0) {
                $errores[] = "Fila {$lineNumber}: monto invalido.";
                continue;
            }

            $vencimiento = $this->parseDate($rawFecha);
            if ($vencimiento === null) {
                $errores[] = "Fila {$lineNumber}: fecha de vencimiento invalida (usa AAAA-MM-DD o DD/MM/AAAA).";
                continue;
            }

            $cliente = null;
            if ($documento !== '') {
                $cliente = Cliente::query()
                    ->where('empresa_id', $empresaId)
                    ->where('documento', $documento)
                    ->first();
            }

            if ($cliente === null && $nombre !== '') {
                $cliente = Cliente::query()
                    ->where('empresa_id', $empresaId)
                    ->whereRaw('lower(nombre_completo) = ?', [mb_strtolower($nombre, 'UTF-8')])
                    ->first();
            }

            if ($cliente === null) {
                if ($crearClientesFaltantes && $nombre !== '') {
                    $cliente = Cliente::query()->create([
                        'empresa_id' => $empresaId,
                        'nombre_completo' => $nombre,
                        'documento' => $documento !== '' ? $documento : null,
                        'activo' => true,
                    ]);
                    $clientesCreados++;
                } else {
                    $errores[] = "Fila {$lineNumber}: cliente no encontrado.";
                    continue;
                }
            }

            Deuda::query()->create([
                'empresa_id' => $empresaId,
                'cliente_id' => $cliente->id,
                'concepto' => $concepto,
                'monto_cents' => $montoCents,
                'vencimiento' => $vencimiento,
                'estado' => DeudaEstado::Pendiente,
            ]);

            $creadas++;
            $montoTotalCents += $montoCents;
        }

        return [
            'tipo' => 'deudas',
            'creadas' => $creadas,
            'clientes_creados' => $clientesCreados,
            'monto_total_cents' => $montoTotalCents,
            'errores' => array_slice($errores, 0, 15),
        ];
    }

    private function readRows(UploadedFile $file): array
    {
        $spreadsheet = IOFactory::load($file->getRealPath());
        $sheet = $spreadsheet->getActiveSheet();

        return $sheet->toArray(null, true, false, false);
    }

    private function buildHeaderMap(array $headerRow): array
    {
        $map = [];
        foreach ($headerRow as $index => $label) {
            $normalized = $this->normalizer->normalize((string) $label);
            if ($normalized !== null) {
                $key = str_replace([' ', '-', '/'], '_', $normalized);
                $map[$key] = $index;
            }
        }

        return $map;
    }

    private function findColumn(array $headerMap, array $candidates): ?int
    {
        foreach ($candidates as $candidate) {
            if (array_key_exists($candidate, $headerMap)) {
                return $headerMap[$candidate];
            }
        }

        return null;
    }

    private function cellString(array $row, ?int $index): string
    {
        if ($index === null || ! array_key_exists($index, $row) || $row[$index] === null) {
            return '';
        }

        return trim((string) $row[$index]);
    }

    private function parseMontoToCents(mixed $value): ?int
    {
        if ($value === null) {
            return null;
        }

        $text = trim((string) $value);
        $text = preg_replace('/^S\/\s*/i', '', $text) ?? $text;
        $text = trim($text);

        if ($text === '') {
            return null;
        }

        if (preg_match('/^\d+,\d{1,2}$/', $text)) {
            $text = str_replace(',', '.', $text);
        }

        try {
            return MoneyParser::solesToCents($text);
        } catch (InvalidArgumentException) {
            return null;
        }
    }

    private function parseDate(mixed $value): ?string
    {
        if ($value === null || trim((string) $value) === '') {
            return null;
        }

        if (is_numeric($value)) {
            try {
                return CarbonImmutable::instance(
                    SpreadsheetDate::excelToDateTimeObject((float) $value)
                )->format('Y-m-d');
            } catch (Throwable) {
                return null;
            }
        }

        $text = trim((string) $value);

        foreach (['Y-m-d', 'd/m/Y', 'd-m-Y'] as $format) {
            try {
                $parsed = CarbonImmutable::createFromFormat($format, $text);
                if ($parsed !== false) {
                    return $parsed->format('Y-m-d');
                }
            } catch (Throwable) {
            }
        }

        try {
            return CarbonImmutable::parse($text)->format('Y-m-d');
        } catch (Throwable) {
            return null;
        }
    }

    private function styleTemplate($sheet, string $headerRange, array $columns): void
    {
        $sheet->getStyle($headerRange)->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => 'EA580C'],
            ],
        ]);

        foreach ($columns as $column) {
            $sheet->getColumnDimension($column)->setAutoSize(true);
        }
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
}

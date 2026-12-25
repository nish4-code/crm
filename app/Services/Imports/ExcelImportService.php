<?php

namespace App\Services\Imports;

use App\Enums\DebtStatus;
use App\Models\Client;
use App\Models\ClientAlias;
use App\Models\Debt;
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

    public function generateClientsTemplate(): StreamedResponse
    {
        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Clientes');
        $sheet->fromArray([
            ['nombre_completo', 'documento', 'telefono', 'alias', 'notas'],
            ['Juan Carlos Pérez', '45891234', '987654321', 'Juan Car*; J Perez*', 'Plan fibra 100 Mbps'],
        ], null, 'A1');

        $this->styleTemplate($sheet, 'A1:E1', ['A', 'B', 'C', 'D', 'E']);

        return $this->streamSpreadsheet($spreadsheet, 'plantilla-clientes.xlsx');
    }

    public function generateDebtsTemplate(): StreamedResponse
    {
        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Deudas');
        $sheet->fromArray([
            ['documento_cliente', 'nombre_cliente', 'concepto', 'monto_soles', 'vencimiento'],
            ['45891234', 'Juan Carlos Pérez', 'Mensualidad enero 2027', '70.00', '2027-01-25'],
        ], null, 'A1');

        $this->styleTemplate($sheet, 'A1:E1', ['A', 'B', 'C', 'D', 'E']);

        return $this->streamSpreadsheet($spreadsheet, 'plantilla-deudas.xlsx');
    }

    public function importClients(UploadedFile $file, string $companyId, string $userId): array
    {
        $rows = $this->readRows($file);

        if (count($rows) < 2) {
            return [
                'type' => 'clients',
                'created' => 0,
                'updated' => 0,
                'aliases_created' => 0,
                'errors' => ['El archivo no contiene filas de datos.'],
            ];
        }

        $headerMap = $this->buildHeaderMap($rows[0]);
        $nameCol = $this->findColumn($headerMap, ['full_name', 'nombre_completo', 'nombre', 'cliente']);
        $docCol = $this->findColumn($headerMap, ['document_number', 'documento', 'dni', 'ruc', 'dni_ruc']);
        $phoneCol = $this->findColumn($headerMap, ['phone', 'telefono', 'celular', 'whatsapp']);
        $aliasCol = $this->findColumn($headerMap, ['alias', 'alias_yape', 'alias_pagador']);
        $notesCol = $this->findColumn($headerMap, ['notes', 'notas', 'observaciones']);

        if ($nameCol === null) {
            return [
                'type' => 'clients',
                'created' => 0,
                'updated' => 0,
                'aliases_created' => 0,
                'errors' => ['Falta la columna obligatoria "nombre_completo" o "nombre".'],
            ];
        }

        $created = 0;
        $updated = 0;
        $aliasesCreated = 0;
        $errors = [];

        foreach (array_slice($rows, 1) as $index => $row) {
            $lineNumber = $index + 2;
            $fullName = $this->cellString($row, $nameCol);
            $document = $this->cellString($row, $docCol);
            $phone = $this->cellString($row, $phoneCol);
            $aliasRaw = $this->cellString($row, $aliasCol);
            $notes = $this->cellString($row, $notesCol);

            if ($fullName === '' && $document === '' && $phone === '' && $aliasRaw === '') {
                continue;
            }

            if ($fullName === '') {
                $errors[] = "Fila {$lineNumber}: el nombre del cliente es obligatorio.";
                continue;
            }

            $existing = null;
            if ($document !== '') {
                $existing = Client::query()
                    ->where('company_id', $companyId)
                    ->where('document_number', $document)
                    ->first();
            }

            if ($existing === null) {
                $existing = Client::query()
                    ->where('company_id', $companyId)
                    ->whereRaw('lower(full_name) = ?', [mb_strtolower($fullName, 'UTF-8')])
                    ->first();
            }

            if ($existing !== null) {
                $existing->update([
                    'full_name' => $fullName,
                    'document_number' => $document !== '' ? $document : $existing->document_number,
                    'phone' => $phone !== '' ? $phone : $existing->phone,
                    'notes' => $notes !== '' ? $notes : $existing->notes,
                ]);
                $client = $existing;
                $updated++;
            } else {
                $client = Client::query()->create([
                    'company_id' => $companyId,
                    'full_name' => $fullName,
                    'document_number' => $document !== '' ? $document : null,
                    'phone' => $phone !== '' ? $phone : null,
                    'notes' => $notes !== '' ? $notes : null,
                    'is_active' => true,
                ]);
                $created++;
            }

            if ($aliasRaw !== '') {
                $parts = preg_split('/[;,]+/', $aliasRaw) ?: [];
                foreach ($parts as $part) {
                    $cleanAlias = trim($part);
                    $normalized = $this->normalizer->normalize($cleanAlias);
                    if ($normalized === null) {
                        continue;
                    }

                    $aliasRecord = ClientAlias::query()->firstOrCreate(
                        [
                            'company_id' => $companyId,
                            'client_id' => $client->id,
                            'normalized_alias' => $normalized,
                        ],
                        [
                            'raw_alias' => $cleanAlias,
                            'source' => 'import',
                            'created_by' => $userId,
                        ]
                    );

                    if ($aliasRecord->wasRecentlyCreated) {
                        $aliasesCreated++;
                    }
                }
            }
        }

        return [
            'type' => 'clients',
            'created' => $created,
            'updated' => $updated,
            'aliases_created' => $aliasesCreated,
            'errors' => array_slice($errors, 0, 15),
        ];
    }

    public function importDebts(
        UploadedFile $file,
        string $companyId,
        bool $createMissingClients = true,
    ): array {
        $rows = $this->readRows($file);

        if (count($rows) < 2) {
            return [
                'type' => 'debts',
                'created' => 0,
                'clients_created' => 0,
                'total_amount_cents' => 0,
                'errors' => ['El archivo no contiene filas de datos.'],
            ];
        }

        $headerMap = $this->buildHeaderMap($rows[0]);
        $docCol = $this->findColumn($headerMap, ['client_document', 'documento_cliente', 'documento', 'dni', 'ruc']);
        $nameCol = $this->findColumn($headerMap, ['client_name', 'nombre_cliente', 'cliente', 'nombre_completo', 'nombre']);
        $conceptCol = $this->findColumn($headerMap, ['concept', 'concepto', 'descripcion', 'detalle']);
        $amountCol = $this->findColumn($headerMap, ['amount_soles', 'monto_soles', 'monto', 'importe', 'total']);
        $dueDateCol = $this->findColumn($headerMap, ['due_date', 'vencimiento', 'fecha_vencimiento', 'fecha']);

        if ($conceptCol === null || $amountCol === null || $dueDateCol === null) {
            return [
                'type' => 'debts',
                'created' => 0,
                'clients_created' => 0,
                'total_amount_cents' => 0,
                'errors' => ['Faltan columnas obligatorias: "concepto", "monto_soles" y "vencimiento".'],
            ];
        }

        if ($docCol === null && $nameCol === null) {
            return [
                'type' => 'debts',
                'created' => 0,
                'clients_created' => 0,
                'total_amount_cents' => 0,
                'errors' => ['Debes incluir al menos la columna "documento_cliente" o "nombre_cliente".'],
            ];
        }

        $created = 0;
        $clientsCreated = 0;
        $totalAmountCents = 0;
        $errors = [];

        foreach (array_slice($rows, 1) as $index => $row) {
            $lineNumber = $index + 2;
            $document = $this->cellString($row, $docCol);
            $fullName = $this->cellString($row, $nameCol);
            $concept = $this->cellString($row, $conceptCol);
            $rawAmount = $row[$amountCol] ?? null;
            $rawDate = $row[$dueDateCol] ?? null;

            if ($document === '' && $fullName === '' && $concept === '' && ($rawAmount === null || trim((string) $rawAmount) === '')) {
                continue;
            }

            if ($concept === '') {
                $errors[] = "Fila {$lineNumber}: el concepto es obligatorio.";
                continue;
            }

            $amountCents = $this->parseAmountToCents($rawAmount);
            if ($amountCents === null || $amountCents <= 0) {
                $errors[] = "Fila {$lineNumber}: monto inválido.";
                continue;
            }

            $dueDate = $this->parseDate($rawDate);
            if ($dueDate === null) {
                $errors[] = "Fila {$lineNumber}: fecha de vencimiento inválida (usa AAAA-MM-DD o DD/MM/AAAA).";
                continue;
            }

            $client = null;
            if ($document !== '') {
                $client = Client::query()
                    ->where('company_id', $companyId)
                    ->where('document_number', $document)
                    ->first();
            }

            if ($client === null && $fullName !== '') {
                $client = Client::query()
                    ->where('company_id', $companyId)
                    ->whereRaw('lower(full_name) = ?', [mb_strtolower($fullName, 'UTF-8')])
                    ->first();
            }

            if ($client === null) {
                if ($createMissingClients && $fullName !== '') {
                    $client = Client::query()->create([
                        'company_id' => $companyId,
                        'full_name' => $fullName,
                        'document_number' => $document !== '' ? $document : null,
                        'is_active' => true,
                    ]);
                    $clientsCreated++;
                } else {
                    $errors[] = "Fila {$lineNumber}: cliente no encontrado.";
                    continue;
                }
            }

            Debt::query()->create([
                'company_id' => $companyId,
                'client_id' => $client->id,
                'concept' => $concept,
                'amount_cents' => $amountCents,
                'paid_amount_cents' => 0,
                'pending_balance_cents' => $amountCents,
                'due_date' => $dueDate,
                'status' => DebtStatus::Pending,
            ]);

            $created++;
            $totalAmountCents += $amountCents;
        }

        return [
            'type' => 'debts',
            'created' => $created,
            'clients_created' => $clientsCreated,
            'total_amount_cents' => $totalAmountCents,
            'errors' => array_slice($errors, 0, 15),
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

    private function parseAmountToCents(mixed $value): ?int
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
                'startColor' => ['rgb' => '18181B'],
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

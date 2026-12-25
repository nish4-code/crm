<?php

namespace App\Services\Imports;

use App\Enums\NotificationStatus;
use App\Enums\PaymentStatus;
use App\Models\Device;
use App\Models\RawNotification;
use App\Models\ReceivingAccount;
use App\Services\Reconciliation\AliasNormalizer;
use App\Services\Reconciliation\ReconciliationEngine;
use App\Support\MoneyParser;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;
use InvalidArgumentException;
use PhpOffice\PhpSpreadsheet\IOFactory;

final class BankStatementImportService
{
    public function __construct(
        private readonly AliasNormalizer $normalizer,
        private readonly ReconciliationEngine $engine,
    ) {}

    public function import(UploadedFile $file, ReceivingAccount $account): array
    {
        $spreadsheet = IOFactory::load($file->getRealPath());
        $rows = $spreadsheet->getActiveSheet()->toArray(null, true, false, false);

        if (count($rows) < 2) {
            return ['processed' => 0, 'auto_reconciled' => 0, 'in_review' => 0, 'duplicates' => 0];
        }

        $headerMap = [];
        foreach ($rows[0] as $idx => $label) {
            $norm = $this->normalizer->normalize((string) $label);
            if ($norm !== null) {
                $headerMap[str_replace([' ', '-', '/'], '_', $norm)] = $idx;
            }
        }

        $payerCol = $this->findCol($headerMap, ['payer', 'pagador', 'descripcion', 'detalle', 'cliente', 'ordenante']);
        $amountCol = $this->findCol($headerMap, ['amount', 'monto', 'abono', 'importe', 'credito', 'monto_soles']);
        $dateCol = $this->findCol($headerMap, ['date', 'fecha', 'fecha_operacion', 'fecha_pago']);
        $opCol = $this->findCol($headerMap, ['operation', 'operacion', 'numero_operacion', 'nro_operacion', 'codigo']);

        if ($payerCol === null || $amountCol === null) {
            return ['processed' => 0, 'auto_reconciled' => 0, 'in_review' => 0, 'duplicates' => 0];
        }

        $device = Device::query()
            ->where('receiving_account_id', $account->id)
            ->first();

        if ($device === null) {
            $device = Device::query()->create([
                'company_id' => $account->company_id,
                'receiving_account_id' => $account->id,
                'name' => 'Extracto '.$account->name,
                'api_key_hash' => hash('sha256', 'statement_'.$account->id.'_'.now()->timestamp),
                'api_key_prefix' => substr('ext_'.$account->id, 0, 12),
                'is_active' => false,
            ]);
        }

        $processed = 0;
        $auto = 0;
        $inReview = 0;
        $duplicates = 0;

        foreach (array_slice($rows, 1) as $row) {
            $payer = trim((string) ($row[$payerCol] ?? ''));
            $rawAmount = trim((string) ($row[$amountCol] ?? ''));
            $date = $dateCol !== null ? trim((string) ($row[$dateCol] ?? '')) : '';
            $op = $opCol !== null ? trim((string) ($row[$opCol] ?? '')) : '';

            if ($payer === '' || $rawAmount === '') {
                continue;
            }

            $cleanAmount = preg_replace('/^S\/\s*/i', '', $rawAmount) ?? $rawAmount;
            try {
                $cents = MoneyParser::solesToCents($cleanAmount);
            } catch (InvalidArgumentException) {
                continue;
            }

            if ($cents <= 0) {
                continue;
            }

            $amountFormatted = number_format($cents / 100, 2, '.', '');
            $title = 'Extracto '.ucfirst($account->provider);
            $body = "Recibiste una transferencia de {$payer} por S/ {$amountFormatted}".($op !== '' ? " Op. {$op}" : '');
            $hash = hash('sha256', implode('|', ['statement', (string) $account->id, $payer, (string) $cents, $date, $op]));

            $inserted = RawNotification::query()->insertOrIgnore([
                'id' => (string) Str::uuid7(),
                'company_id' => $account->company_id,
                'device_id' => $device->id,
                'receiving_account_id' => $account->id,
                'source_app' => 'statement_'.$account->provider,
                'raw_title' => $title,
                'raw_body' => $body,
                'raw_payload' => json_encode(['statement' => true, 'operation' => $op, 'date' => $date], JSON_THROW_ON_ERROR),
                'dedupe_hash' => $hash,
                'processing_status' => NotificationStatus::Received->value,
                'received_at' => now(),
            ]);

            if ($inserted === 0) {
                $duplicates++;
                continue;
            }

            $notification = RawNotification::query()
                ->with('receivingAccount')
                ->where('company_id', $account->company_id)
                ->where('dedupe_hash', $hash)
                ->first();

            if ($notification !== null) {
                $res = $this->engine->processNotification($notification);
                $processed++;
                if ($res->status === PaymentStatus::AutoReconciled) {
                    $auto++;
                } elseif ($res->status === PaymentStatus::InReview) {
                    $inReview++;
                }
            }
        }

        return [
            'processed' => $processed,
            'auto_reconciled' => $auto,
            'in_review' => $inReview,
            'duplicates' => $duplicates,
        ];
    }

    private function findCol(array $map, array $candidates): ?int
    {
        foreach ($candidates as $key) {
            if (array_key_exists($key, $map)) {
                return $map[$key];
            }
        }

        return null;
    }
}

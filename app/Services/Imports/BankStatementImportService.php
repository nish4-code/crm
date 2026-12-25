<?php

namespace App\Services\Imports;

use App\Enums\AvisoEstado;
use App\Enums\PagoEstado;
use App\Models\AvisoCrudo;
use App\Models\CuentaReceptora;
use App\Models\Dispositivo;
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

    public function import(UploadedFile $file, CuentaReceptora $cuenta): array
    {
        $spreadsheet = IOFactory::load($file->getRealPath());
        $rows = $spreadsheet->getActiveSheet()->toArray(null, true, false, false);

        if (count($rows) < 2) {
            return ['procesados' => 0, 'auto_conciliados' => 0, 'en_revision' => 0, 'duplicados' => 0];
        }

        $headerMap = [];
        foreach ($rows[0] as $idx => $label) {
            $norm = $this->normalizer->normalize((string) $label);
            if ($norm !== null) {
                $headerMap[str_replace([' ', '-', '/'], '_', $norm)] = $idx;
            }
        }

        $pagadorCol = $this->findCol($headerMap, ['pagador', 'descripcion', 'detalle', 'cliente', 'ordenante']);
        $montoCol = $this->findCol($headerMap, ['monto', 'abono', 'importe', 'credito', 'monto_soles']);
        $fechaCol = $this->findCol($headerMap, ['fecha', 'fecha_operacion', 'fecha_pago']);
        $opCol = $this->findCol($headerMap, ['operacion', 'numero_operacion', 'nro_operacion', 'codigo']);

        if ($pagadorCol === null || $montoCol === null) {
            return ['procesados' => 0, 'auto_conciliados' => 0, 'en_revision' => 0, 'duplicados' => 0];
        }

        $dispositivo = Dispositivo::query()
            ->where('cuenta_receptora_id', $cuenta->id)
            ->first();

        if ($dispositivo === null) {
            $dispositivo = Dispositivo::query()->create([
                'empresa_id' => $cuenta->empresa_id,
                'cuenta_receptora_id' => $cuenta->id,
                'nombre' => 'Extracto '.$cuenta->nombre,
                'api_key_hash' => hash('sha256', 'extracto_'.$cuenta->id.'_'.now()->timestamp),
                'api_key_prefix' => 'ext_'.$cuenta->id,
                'activo' => false,
            ]);
        }

        $procesados = 0;
        $auto = 0;
        $revision = 0;
        $duplicados = 0;

        foreach (array_slice($rows, 1) as $row) {
            $pagador = trim((string) ($row[$pagadorCol] ?? ''));
            $rawMonto = trim((string) ($row[$montoCol] ?? ''));
            $fecha = $fechaCol !== null ? trim((string) ($row[$fechaCol] ?? '')) : '';
            $op = $opCol !== null ? trim((string) ($row[$opCol] ?? '')) : '';

            if ($pagador === '' || $rawMonto === '') {
                continue;
            }

            $cleanMonto = preg_replace('/^S\/\s*/i', '', $rawMonto) ?? $rawMonto;
            try {
                $cents = MoneyParser::solesToCents($cleanMonto);
            } catch (InvalidArgumentException) {
                continue;
            }

            if ($cents <= 0) {
                continue;
            }

            $montoFormatted = number_format($cents / 100, 2, '.', '');
            $titulo = 'Extracto '.ucfirst($cuenta->proveedor);
            $cuerpo = "Recibiste una transferencia de {$pagador} por S/ {$montoFormatted}".($op !== '' ? " Op. {$op}" : '');
            $hash = hash('sha256', implode('|', ['extracto', (string) $cuenta->id, $pagador, (string) $cents, $fecha, $op]));

            $inserted = AvisoCrudo::query()->insertOrIgnore([
                'id' => (string) Str::uuid7(),
                'empresa_id' => $cuenta->empresa_id,
                'dispositivo_id' => $dispositivo->id,
                'cuenta_receptora_id' => $cuenta->id,
                'app_origen' => 'extracto_'.$cuenta->proveedor,
                'titulo_raw' => $titulo,
                'cuerpo_raw' => $cuerpo,
                'payload_raw' => json_encode(['extracto' => true, 'operacion' => $op, 'fecha' => $fecha], JSON_THROW_ON_ERROR),
                'hash_dedupe' => $hash,
                'estado_proceso' => AvisoEstado::Recibido->value,
                'recibido_at' => now(),
            ]);

            if ($inserted === 0) {
                $duplicados++;
                continue;
            }

            $aviso = AvisoCrudo::query()
                ->with('cuentaReceptora')
                ->where('empresa_id', $cuenta->empresa_id)
                ->where('hash_dedupe', $hash)
                ->first();

            if ($aviso !== null) {
                $res = $this->engine->processAviso($aviso);
                $procesados++;
                if ($res->estado === PagoEstado::AutoConciliado) {
                    $auto++;
                } elseif ($res->estado === PagoEstado::EnRevision) {
                    $revision++;
                }
            }
        }

        return [
            'procesados' => $procesados,
            'auto_conciliados' => $auto,
            'en_revision' => $revision,
            'duplicados' => $duplicados,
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

<?php

namespace App\Services\Reconciliation;

use App\DTOs\ReconciliationResult;
use App\Enums\AvisoEstado;
use App\Enums\DeudaEstado;
use App\Enums\HistorialAccion;
use App\Enums\MotivoRevision;
use App\Enums\PagoEstado;
use App\Jobs\DispatchEmpresaWebhooksJob;
use App\Models\AvisoCrudo;
use App\Models\ClienteAlias;
use App\Models\ConciliacionHistorial;
use App\Models\CuentaReceptora;
use App\Models\Deuda;
use App\Models\PagoAplicacion;
use App\Models\PagoRecibido;
use App\Services\Notifications\PaymentAlertService;
use App\Services\Parsers\ParserResolver;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Throwable;

final class ReconciliationEngine
{
    public function __construct(
        private readonly ParserResolver $parserResolver,
        private readonly AliasNormalizer $normalizer,
        private readonly PaymentAlertService $alertService,
    ) {}

    public function processAviso(AvisoCrudo $aviso): ReconciliationResult
    {
        $result = DB::transaction(function () use ($aviso): ReconciliationResult {
            $cuenta = $aviso->cuentaReceptora;
            $proveedor = $cuenta?->proveedor ?? 'yape';
            $parser = $this->parserResolver->resolve($proveedor);
            $parsed = $parser->parse($aviso->titulo_raw, $aviso->cuerpo_raw);
            $fechaPago = $this->resolveFechaPago($aviso);

            if (! $parsed->isValid()) {
                $pago = PagoRecibido::query()->create([
                    'empresa_id' => $aviso->empresa_id,
                    'aviso_crudo_id' => $aviso->id,
                    'cuenta_receptora_id' => $aviso->cuenta_receptora_id,
                    'proveedor' => $proveedor,
                    'pagador_raw' => $parsed->pagadorRaw,
                    'pagador_normalizado' => $parsed->pagadorNormalizado,
                    'monto_cents' => $parsed->montoCents,
                    'codigo_seguridad' => $parsed->codigoSeguridad,
                    'fecha_pago' => $fechaPago,
                    'estado' => PagoEstado::EnRevision,
                    'motivo_revision' => MotivoRevision::DatosIncompletos,
                ]);

                $aviso->forceFill([
                    'estado_proceso' => AvisoEstado::ErrorParseo,
                    'error_detalle' => 'No se pudo extraer pagador o monto valido.',
                    'procesado_at' => now(),
                ])->save();

                return new ReconciliationResult($pago, PagoEstado::EnRevision, MotivoRevision::DatosIncompletos);
            }

            if ($this->isOwnAccountTransfer($aviso->empresa_id, $parsed->pagadorNormalizado)) {
                $pago = PagoRecibido::query()->create([
                    'empresa_id' => $aviso->empresa_id,
                    'aviso_crudo_id' => $aviso->id,
                    'cuenta_receptora_id' => $aviso->cuenta_receptora_id,
                    'proveedor' => $proveedor,
                    'pagador_raw' => $parsed->pagadorRaw,
                    'pagador_normalizado' => $parsed->pagadorNormalizado,
                    'monto_cents' => $parsed->montoCents,
                    'codigo_seguridad' => $parsed->codigoSeguridad,
                    'fecha_pago' => $fechaPago,
                    'estado' => PagoEstado::Ignorado,
                    'motivo_revision' => MotivoRevision::TransferenciaPropia,
                    'resuelto_at' => now(),
                ]);

                ConciliacionHistorial::query()->create([
                    'empresa_id' => $aviso->empresa_id,
                    'pago_recibido_id' => $pago->id,
                    'deuda_id' => null,
                    'usuario_id' => null,
                    'accion' => HistorialAccion::Ignorar,
                    'motivo' => 'Transferencia propia detectada automaticamente.',
                    'estado_anterior' => ['pago_estado' => null],
                    'estado_nuevo' => [
                        'pago_estado' => PagoEstado::Ignorado->value,
                        'motivo_revision' => MotivoRevision::TransferenciaPropia->value,
                    ],
                ]);

                $this->markAvisoProcessed($aviso);

                return new ReconciliationResult($pago, PagoEstado::Ignorado, MotivoRevision::TransferenciaPropia);
            }

            $isPossibleDuplicate = PagoRecibido::query()
                ->where('empresa_id', $aviso->empresa_id)
                ->where('cuenta_receptora_id', $aviso->cuenta_receptora_id)
                ->where('pagador_normalizado', $parsed->pagadorNormalizado)
                ->where('monto_cents', $parsed->montoCents)
                ->where('aviso_crudo_id', '!=', $aviso->id)
                ->whereBetween('fecha_pago', [
                    $fechaPago->subMinutes(15),
                    $fechaPago->addMinutes(15),
                ])
                ->exists();

            if ($isPossibleDuplicate) {
                $pago = PagoRecibido::query()->create([
                    'empresa_id' => $aviso->empresa_id,
                    'aviso_crudo_id' => $aviso->id,
                    'cuenta_receptora_id' => $aviso->cuenta_receptora_id,
                    'proveedor' => $proveedor,
                    'pagador_raw' => $parsed->pagadorRaw,
                    'pagador_normalizado' => $parsed->pagadorNormalizado,
                    'monto_cents' => $parsed->montoCents,
                    'codigo_seguridad' => $parsed->codigoSeguridad,
                    'fecha_pago' => $fechaPago,
                    'estado' => PagoEstado::EnRevision,
                    'motivo_revision' => MotivoRevision::PosibleDuplicado,
                ]);

                $this->markAvisoProcessed($aviso);

                return new ReconciliationResult($pago, PagoEstado::EnRevision, MotivoRevision::PosibleDuplicado);
            }

            $clienteIds = ClienteAlias::query()
                ->where('empresa_id', $aviso->empresa_id)
                ->where('alias_normalizado', $parsed->pagadorNormalizado)
                ->pluck('cliente_id')
                ->unique()
                ->values();

            if ($clienteIds->isEmpty()) {
                $pago = PagoRecibido::query()->create([
                    'empresa_id' => $aviso->empresa_id,
                    'aviso_crudo_id' => $aviso->id,
                    'cuenta_receptora_id' => $aviso->cuenta_receptora_id,
                    'proveedor' => $proveedor,
                    'pagador_raw' => $parsed->pagadorRaw,
                    'pagador_normalizado' => $parsed->pagadorNormalizado,
                    'monto_cents' => $parsed->montoCents,
                    'codigo_seguridad' => $parsed->codigoSeguridad,
                    'fecha_pago' => $fechaPago,
                    'estado' => PagoEstado::EnRevision,
                    'motivo_revision' => MotivoRevision::SinAlias,
                ]);

                $this->markAvisoProcessed($aviso);

                return new ReconciliationResult($pago, PagoEstado::EnRevision, MotivoRevision::SinAlias);
            }

            $candidateDeudas = Deuda::query()
                ->where('empresa_id', $aviso->empresa_id)
                ->whereIn('cliente_id', $clienteIds)
                ->where('estado', DeudaEstado::Pendiente)
                ->where('monto_cents', $parsed->montoCents)
                ->lockForUpdate()
                ->get();

            if ($candidateDeudas->count() === 1) {
                $deuda = $candidateDeudas->first();

                $pago = PagoRecibido::query()->create([
                    'empresa_id' => $aviso->empresa_id,
                    'aviso_crudo_id' => $aviso->id,
                    'cuenta_receptora_id' => $aviso->cuenta_receptora_id,
                    'proveedor' => $proveedor,
                    'pagador_raw' => $parsed->pagadorRaw,
                    'pagador_normalizado' => $parsed->pagadorNormalizado,
                    'monto_cents' => $parsed->montoCents,
                    'monto_aplicado_cents' => $parsed->montoCents,
                    'monto_disponible_cents' => 0,
                    'codigo_seguridad' => $parsed->codigoSeguridad,
                    'fecha_pago' => $fechaPago,
                    'estado' => PagoEstado::AutoConciliado,
                    'motivo_revision' => null,
                    'deuda_id' => $deuda->id,
                    'resuelto_at' => now(),
                ]);

                $deuda->forceFill([
                    'estado' => DeudaEstado::Pagada,
                    'monto_pagado_cents' => $deuda->monto_cents,
                    'saldo_pendiente_cents' => 0,
                    'pago_asignado_id' => $pago->id,
                    'empate_pago_id' => null,
                    'pagada_at' => $pago->fecha_pago,
                ])->save();

                PagoAplicacion::query()->create([
                    'empresa_id' => $aviso->empresa_id,
                    'pago_recibido_id' => $pago->id,
                    'deuda_id' => $deuda->id,
                    'cliente_id' => $deuda->cliente_id,
                    'monto_aplicado_cents' => $parsed->montoCents,
                    'tipo' => 'aplicacion',
                    'usuario_id' => null,
                    'notas' => 'Auto conciliacion exacta.',
                ]);

                ConciliacionHistorial::query()->create([
                    'empresa_id' => $aviso->empresa_id,
                    'pago_recibido_id' => $pago->id,
                    'deuda_id' => $deuda->id,
                    'usuario_id' => null,
                    'accion' => HistorialAccion::AutoAsignar,
                    'motivo' => 'Coincidencia unica por alias y monto exacto.',
                    'estado_anterior' => [
                        'deuda_estado' => DeudaEstado::Pendiente->value,
                    ],
                    'estado_nuevo' => [
                        'pago_estado' => PagoEstado::AutoConciliado->value,
                        'deuda_estado' => DeudaEstado::Pagada->value,
                        'deuda_id' => $deuda->id,
                    ],
                ]);

                $this->markAvisoProcessed($aviso);

                return new ReconciliationResult($pago, PagoEstado::AutoConciliado, null, $deuda->id);
            }

            if ($candidateDeudas->count() >= 2) {
                $pago = PagoRecibido::query()->create([
                    'empresa_id' => $aviso->empresa_id,
                    'aviso_crudo_id' => $aviso->id,
                    'cuenta_receptora_id' => $aviso->cuenta_receptora_id,
                    'proveedor' => $proveedor,
                    'pagador_raw' => $parsed->pagadorRaw,
                    'pagador_normalizado' => $parsed->pagadorNormalizado,
                    'monto_cents' => $parsed->montoCents,
                    'codigo_seguridad' => $parsed->codigoSeguridad,
                    'fecha_pago' => $fechaPago,
                    'estado' => PagoEstado::EnRevision,
                    'motivo_revision' => MotivoRevision::Empate,
                ]);

                $deudaIds = $candidateDeudas->pluck('id')->all();

                Deuda::query()
                    ->where('empresa_id', $aviso->empresa_id)
                    ->whereIn('id', $deudaIds)
                    ->update([
                        'estado' => DeudaEstado::EnVerificacion->value,
                        'empate_pago_id' => $pago->id,
                        'updated_at' => now(),
                    ]);

                ConciliacionHistorial::query()->create([
                    'empresa_id' => $aviso->empresa_id,
                    'pago_recibido_id' => $pago->id,
                    'deuda_id' => null,
                    'usuario_id' => null,
                    'accion' => HistorialAccion::MarcarEnVerificacion,
                    'motivo' => 'Multiples deudas coinciden con el alias y monto.',
                    'estado_anterior' => [
                        'deuda_ids' => $deudaIds,
                        'deuda_estado' => DeudaEstado::Pendiente->value,
                    ],
                    'estado_nuevo' => [
                        'pago_estado' => PagoEstado::EnRevision->value,
                        'motivo_revision' => MotivoRevision::Empate->value,
                        'deuda_ids' => $deudaIds,
                        'deuda_estado' => DeudaEstado::EnVerificacion->value,
                    ],
                ]);

                $this->markAvisoProcessed($aviso);

                return new ReconciliationResult($pago, PagoEstado::EnRevision, MotivoRevision::Empate);
            }

            $pago = PagoRecibido::query()->create([
                'empresa_id' => $aviso->empresa_id,
                'aviso_crudo_id' => $aviso->id,
                'cuenta_receptora_id' => $aviso->cuenta_receptora_id,
                'proveedor' => $proveedor,
                'pagador_raw' => $parsed->pagadorRaw,
                'pagador_normalizado' => $parsed->pagadorNormalizado,
                'monto_cents' => $parsed->montoCents,
                'codigo_seguridad' => $parsed->codigoSeguridad,
                'fecha_pago' => $fechaPago,
                'estado' => PagoEstado::EnRevision,
                'motivo_revision' => MotivoRevision::MontoDistinto,
            ]);

            $this->markAvisoProcessed($aviso);

            return new ReconciliationResult($pago, PagoEstado::EnRevision, MotivoRevision::MontoDistinto);
        });

        if ($result->estado === PagoEstado::AutoConciliado) {
            $this->alertService->notifyPaymentEvent($aviso->empresa_id, 'pago.auto_conciliado', [
                'monto' => MoneyParser::formatCents((int) ($result->pago->monto_cents ?? 0)),
                'pagador' => $result->pago->pagador_raw ?? 'Sin identificar',
                'canal' => ucfirst($result->pago->proveedor),
                'concepto' => $result->pago->deuda?->concepto ?? 'Auto-conciliado',
            ]);

            DispatchEmpresaWebhooksJob::dispatch($aviso->empresa_id, 'pago.conciliado', [
                'pago_id' => $result->pago->id,
                'deuda_id' => $result->deudaId,
                'monto_cents' => $result->pago->monto_cents,
                'proveedor' => $result->pago->proveedor,
            ])->onQueue('webhooks');
        } elseif ($result->estado === PagoEstado::EnRevision) {
            $this->alertService->notifyPaymentEvent($aviso->empresa_id, 'pago.en_revision', [
                'monto' => MoneyParser::formatCents((int) ($result->pago->monto_cents ?? 0)),
                'pagador' => $result->pago->pagador_raw ?? 'Sin identificar',
                'canal' => ucfirst($result->pago->proveedor),
                'concepto' => 'Requiere revisión manual ('.($result->motivoRevision?->value ?? 'pendiente').')',
            ]);
        }

        return $result;
    }

    private function isOwnAccountTransfer(string $empresaId, ?string $pagadorNormalizado): bool
    {
        if ($pagadorNormalizado === null) {
            return false;
        }

        $normalizedAliases = Cache::remember(
            "empresa:{$empresaId}:own_aliases",
            now()->addMinutes(5),
            function () use ($empresaId): array {
                $aliases = CuentaReceptora::query()
                    ->where('empresa_id', $empresaId)
                    ->where('activo', true)
                    ->whereNotNull('titular_alias_propio')
                    ->pluck('titular_alias_propio');

                $result = [];
                foreach ($aliases as $aliasPropio) {
                    $normalized = $this->normalizer->normalize($aliasPropio);
                    if ($normalized !== null) {
                        $result[] = $normalized;
                    }
                }

                return array_values(array_unique($result));
            }
        );

        return in_array($pagadorNormalizado, $normalizedAliases, true);
    }

    private function resolveFechaPago(AvisoCrudo $aviso): CarbonImmutable
    {
        $timestamp = $aviso->payload_raw['timestamp_dispositivo'] ?? null;

        if (is_string($timestamp) && trim($timestamp) !== '') {
            try {
                return CarbonImmutable::parse($timestamp)->setTimezone('America/Lima');
            } catch (Throwable) {
            }
        }

        return CarbonImmutable::parse($aviso->recibido_at ?? now())->setTimezone('America/Lima');
    }

    private function markAvisoProcessed(AvisoCrudo $aviso): void
    {
        $aviso->forceFill([
            'estado_proceso' => AvisoEstado::Procesado,
            'error_detalle' => null,
            'procesado_at' => now(),
        ])->save();
    }
}

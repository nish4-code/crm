<?php

namespace App\Services\Reconciliation;

use App\Enums\DeudaEstado;
use App\Enums\HistorialAccion;
use App\Enums\PagoEstado;
use App\Models\ClienteAlias;
use App\Models\ConciliacionHistorial;
use App\Models\Deuda;
use App\Models\PagoRecibido;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class ReviewActionService
{
    public function asignarPago(int $pagoId, int $deudaId, int $userId, bool $guardarAlias = true): PagoRecibido
    {
        return DB::transaction(function () use ($pagoId, $deudaId, $userId, $guardarAlias): PagoRecibido {
            $pago = PagoRecibido::query()->lockForUpdate()->findOrFail($pagoId);
            $deuda = Deuda::query()->lockForUpdate()->findOrFail($deudaId);

            if ($pago->estado !== PagoEstado::EnRevision) {
                throw ValidationException::withMessages([
                    'pago' => 'El pago ya no se encuentra en revision.',
                ]);
            }

            if (! in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::EnVerificacion], true)) {
                throw ValidationException::withMessages([
                    'deuda_id' => 'La deuda seleccionada no esta disponible para asignacion.',
                ]);
            }

            $estadoAnterior = [
                'pago_estado' => $pago->estado->value,
                'pago_deuda_id' => $pago->deuda_id,
                'deuda_estado' => $deuda->estado->value,
                'deuda_pago_asignado_id' => $deuda->pago_asignado_id,
            ];

            $deuda->forceFill([
                'estado' => DeudaEstado::Pagada,
                'pago_asignado_id' => $pago->id,
                'empate_pago_id' => null,
                'pagada_at' => $pago->fecha_pago,
            ])->save();

            Deuda::query()
                ->where('empresa_id', $pago->empresa_id)
                ->where('empate_pago_id', $pago->id)
                ->where('id', '!=', $deuda->id)
                ->update([
                    'estado' => DeudaEstado::Pendiente->value,
                    'empate_pago_id' => null,
                    'updated_at' => now(),
                ]);

            $pago->forceFill([
                'estado' => PagoEstado::Asignado,
                'deuda_id' => $deuda->id,
                'resuelto_por' => $userId,
                'resuelto_at' => now(),
            ])->save();

            if ($guardarAlias && $pago->pagador_normalizado !== null && $pago->pagador_normalizado !== '') {
                ClienteAlias::query()->firstOrCreate(
                    [
                        'empresa_id' => $pago->empresa_id,
                        'cliente_id' => $deuda->cliente_id,
                        'alias_normalizado' => $pago->pagador_normalizado,
                    ],
                    [
                        'alias_original' => $pago->pagador_raw ?? $pago->pagador_normalizado,
                        'origen' => 'asignacion',
                        'created_by' => $userId,
                    ]
                );
            }

            ConciliacionHistorial::query()->create([
                'empresa_id' => $pago->empresa_id,
                'pago_recibido_id' => $pago->id,
                'deuda_id' => $deuda->id,
                'usuario_id' => $userId,
                'accion' => HistorialAccion::AsignarManual,
                'motivo' => $guardarAlias ? 'Asignacion manual con guardado de alias.' : 'Asignacion manual.',
                'estado_anterior' => $estadoAnterior,
                'estado_nuevo' => [
                    'pago_estado' => PagoEstado::Asignado->value,
                    'pago_deuda_id' => $deuda->id,
                    'deuda_estado' => DeudaEstado::Pagada->value,
                    'deuda_pago_asignado_id' => $pago->id,
                ],
            ]);

            return $pago->fresh(['deuda.cliente', 'cuentaReceptora']);
        });
    }

    public function ignorarPago(int $pagoId, int $userId, string $motivo): PagoRecibido
    {
        return DB::transaction(function () use ($pagoId, $userId, $motivo): PagoRecibido {
            $pago = PagoRecibido::query()->lockForUpdate()->findOrFail($pagoId);

            if ($pago->estado !== PagoEstado::EnRevision) {
                throw ValidationException::withMessages([
                    'pago' => 'El pago ya no se encuentra en revision.',
                ]);
            }

            $estadoAnterior = [
                'pago_estado' => $pago->estado->value,
                'motivo_revision' => $pago->motivo_revision?->value,
            ];

            Deuda::query()
                ->where('empresa_id', $pago->empresa_id)
                ->where('empate_pago_id', $pago->id)
                ->update([
                    'estado' => DeudaEstado::Pendiente->value,
                    'empate_pago_id' => null,
                    'updated_at' => now(),
                ]);

            $pago->forceFill([
                'estado' => PagoEstado::Ignorado,
                'resuelto_por' => $userId,
                'resuelto_at' => now(),
            ])->save();

            ConciliacionHistorial::query()->create([
                'empresa_id' => $pago->empresa_id,
                'pago_recibido_id' => $pago->id,
                'deuda_id' => null,
                'usuario_id' => $userId,
                'accion' => HistorialAccion::Ignorar,
                'motivo' => $motivo,
                'estado_anterior' => $estadoAnterior,
                'estado_nuevo' => [
                    'pago_estado' => PagoEstado::Ignorado->value,
                ],
            ]);

            return $pago->fresh(['cuentaReceptora']);
        });
    }

    public function deshacerPago(int $pagoId, int $userId, ?string $motivo = null): PagoRecibido
    {
        return DB::transaction(function () use ($pagoId, $userId, $motivo): PagoRecibido {
            $pago = PagoRecibido::query()->lockForUpdate()->findOrFail($pagoId);

            if ($pago->estado === PagoEstado::EnRevision) {
                throw ValidationException::withMessages([
                    'pago' => 'El pago ya esta en revision.',
                ]);
            }

            $estadoAnterior = [
                'pago_estado' => $pago->estado->value,
                'pago_deuda_id' => $pago->deuda_id,
            ];

            $deudaId = $pago->deuda_id;

            if (in_array($pago->estado, [PagoEstado::Asignado, PagoEstado::AutoConciliado], true) && $deudaId !== null) {
                $deuda = Deuda::query()->lockForUpdate()->find($deudaId);

                if ($deuda !== null) {
                    $estadoAnterior['deuda_estado'] = $deuda->estado->value;
                    $deuda->forceFill([
                        'estado' => DeudaEstado::Pendiente,
                        'pago_asignado_id' => null,
                        'pagada_at' => null,
                    ])->save();
                }
            }

            $pago->forceFill([
                'estado' => PagoEstado::EnRevision,
                'deuda_id' => null,
                'resuelto_por' => null,
                'resuelto_at' => null,
            ])->save();

            ConciliacionHistorial::query()->create([
                'empresa_id' => $pago->empresa_id,
                'pago_recibido_id' => $pago->id,
                'deuda_id' => $deudaId,
                'usuario_id' => $userId,
                'accion' => HistorialAccion::Deshacer,
                'motivo' => $motivo ?? 'Reversion manual desde bandeja de revision.',
                'estado_anterior' => $estadoAnterior,
                'estado_nuevo' => [
                    'pago_estado' => PagoEstado::EnRevision->value,
                    'pago_deuda_id' => null,
                    'deuda_estado' => $deudaId !== null ? DeudaEstado::Pendiente->value : null,
                ],
            ]);

            return $pago->fresh(['cuentaReceptora']);
        });
    }
}

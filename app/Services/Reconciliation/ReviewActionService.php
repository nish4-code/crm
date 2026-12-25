<?php

namespace App\Services\Reconciliation;

use App\Enums\DeudaEstado;
use App\Enums\HistorialAccion;
use App\Enums\PagoEstado;
use App\Models\Cliente;
use App\Models\ClienteAlias;
use App\Models\ConciliacionHistorial;
use App\Models\Deuda;
use App\Models\PagoAplicacion;
use App\Models\PagoRecibido;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class ReviewActionService
{
    public function asignarPago(string $pagoId, string $deudaId, string $userId, bool $guardarAlias = true): PagoRecibido
    {
        return DB::transaction(function () use ($pagoId, $deudaId, $userId, $guardarAlias): PagoRecibido {
            $pago = PagoRecibido::query()->lockForUpdate()->findOrFail($pagoId);
            $deuda = Deuda::query()->lockForUpdate()->findOrFail($deudaId);

            if ($pago->estado !== PagoEstado::EnRevision) {
                throw ValidationException::withMessages([
                    'pago' => 'El pago ya no se encuentra en revision.',
                ]);
            }

            if (! in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada, DeudaEstado::EnVerificacion], true)) {
                throw ValidationException::withMessages([
                    'deuda_id' => 'La deuda seleccionada no esta disponible para asignacion.',
                ]);
            }

            $estadoAnterior = [
                'pago_estado' => $pago->estado->value,
                'pago_deuda_id' => $pago->deuda_id,
                'deuda_estado' => $deuda->estado->value,
                'deuda_pago_asignado_id' => $deuda->pago_asignado_id,
                'deuda_monto_pagado_cents' => $deuda->monto_pagado_cents,
                'deuda_saldo_pendiente_cents' => $deuda->saldo_pendiente_cents,
            ];

            $montoPago = (int) ($pago->monto_cents ?? $deuda->saldo_pendiente_cents);
            $saldoDeuda = $deuda->saldo_pendiente_cents > 0 ? $deuda->saldo_pendiente_cents : $deuda->monto_cents;
            $montoAplicar = min($montoPago, $saldoDeuda);
            $nuevoPagado = $deuda->monto_pagado_cents + $montoAplicar;
            $nuevoSaldo = max(0, $deuda->monto_cents - $nuevoPagado);
            $esParcial = $nuevoSaldo > 0 && $montoPago < $saldoDeuda;

            $deuda->forceFill([
                'estado' => $esParcial ? DeudaEstado::ParcialmentePagada : DeudaEstado::Pagada,
                'monto_pagado_cents' => $esParcial ? $nuevoPagado : $deuda->monto_cents,
                'saldo_pendiente_cents' => $esParcial ? $nuevoSaldo : 0,
                'pago_asignado_id' => $esParcial ? $deuda->pago_asignado_id : $pago->id,
                'empate_pago_id' => null,
                'pagada_at' => $esParcial ? null : $pago->fecha_pago,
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
                'monto_aplicado_cents' => $montoAplicar,
                'monto_disponible_cents' => max(0, $montoPago - $montoAplicar),
                'resuelto_por' => $userId,
                'resuelto_at' => now(),
            ])->save();

            PagoAplicacion::query()->create([
                'empresa_id' => $pago->empresa_id,
                'pago_recibido_id' => $pago->id,
                'deuda_id' => $deuda->id,
                'cliente_id' => $deuda->cliente_id,
                'monto_aplicado_cents' => $montoAplicar,
                'tipo' => 'aplicacion',
                'usuario_id' => $userId,
                'notas' => $esParcial ? 'Abono parcial desde bandeja de revision.' : 'Asignacion completa.',
            ]);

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
                'accion' => $esParcial ? HistorialAccion::AplicarParcial : HistorialAccion::AsignarManual,
                'motivo' => $esParcial
                    ? 'Abono parcial aplicado manualmente.'
                    : ($guardarAlias ? 'Asignacion manual con guardado de alias.' : 'Asignacion manual.'),
                'estado_anterior' => $estadoAnterior,
                'estado_nuevo' => [
                    'pago_estado' => PagoEstado::Asignado->value,
                    'pago_deuda_id' => $deuda->id,
                    'deuda_estado' => $deuda->estado->value,
                    'monto_aplicado_cents' => $montoAplicar,
                    'saldo_pendiente_cents' => $deuda->saldo_pendiente_cents,
                ],
            ]);

            return $pago->fresh(['deuda.cliente', 'cuentaReceptora']);
        });
    }

    public function aplicarPagoMultiple(
        string $pagoId,
        array $aplicaciones,
        string $userId,
        bool $guardarAlias = true,
        bool $enviarExcedenteASaldoFavor = true,
    ): PagoRecibido {
        return DB::transaction(function () use (
            $pagoId,
            $aplicaciones,
            $userId,
            $guardarAlias,
            $enviarExcedenteASaldoFavor
        ): PagoRecibido {
            $pago = PagoRecibido::query()->lockForUpdate()->findOrFail($pagoId);

            if ($pago->estado !== PagoEstado::EnRevision) {
                throw ValidationException::withMessages([
                    'pago' => 'El pago ya no se encuentra en revision.',
                ]);
            }

            $montoTotalPago = (int) ($pago->monto_cents ?? 0);
            if ($montoTotalPago <= 0) {
                throw ValidationException::withMessages([
                    'pago' => 'El pago no tiene un monto valido para distribuir.',
                ]);
            }

            $sumaSolicitada = 0;
            foreach ($aplicaciones as $item) {
                $sumaSolicitada += (int) $item['monto_cents'];
            }

            if ($sumaSolicitada <= 0 || $sumaSolicitada > $montoTotalPago) {
                throw ValidationException::withMessages([
                    'aplicaciones' => 'La suma distribuida debe ser mayor a cero y no superar el monto del pago.',
                ]);
            }

            $firstDeudaId = null;
            $firstClienteId = null;
            $detalleAplicado = [];

            foreach ($aplicaciones as $item) {
                $deuda = Deuda::query()->lockForUpdate()->findOrFail((string) $item['deuda_id']);
                $montoAplicar = (int) $item['monto_cents'];

                if (! in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada, DeudaEstado::EnVerificacion], true)) {
                    throw ValidationException::withMessages([
                        'aplicaciones' => "La deuda #{$deuda->id} no esta disponible para aplicar pagos.",
                    ]);
                }

                $saldoActual = $deuda->saldo_pendiente_cents > 0 ? $deuda->saldo_pendiente_cents : $deuda->monto_cents;
                if ($montoAplicar > $saldoActual) {
                    throw ValidationException::withMessages([
                        'aplicaciones' => "El monto supera el saldo pendiente de {$deuda->concepto}.",
                    ]);
                }

                $nuevoPagado = $deuda->monto_pagado_cents + $montoAplicar;
                $nuevoSaldo = max(0, $deuda->monto_cents - $nuevoPagado);
                $liquidada = $nuevoSaldo === 0;

                $deuda->forceFill([
                    'estado' => $liquidada ? DeudaEstado::Pagada : DeudaEstado::ParcialmentePagada,
                    'monto_pagado_cents' => $nuevoPagado,
                    'saldo_pendiente_cents' => $nuevoSaldo,
                    'empate_pago_id' => null,
                    'pagada_at' => $liquidada ? $pago->fecha_pago : null,
                ])->save();

                PagoAplicacion::query()->create([
                    'empresa_id' => $pago->empresa_id,
                    'pago_recibido_id' => $pago->id,
                    'deuda_id' => $deuda->id,
                    'cliente_id' => $deuda->cliente_id,
                    'monto_aplicado_cents' => $montoAplicar,
                    'tipo' => 'aplicacion',
                    'usuario_id' => $userId,
                    'notas' => 'Distribucion multiple o parcial.',
                ]);

                if ($firstDeudaId === null) {
                    $firstDeudaId = $deuda->id;
                    $firstClienteId = $deuda->cliente_id;
                }

                $detalleAplicado[] = [
                    'deuda_id' => $deuda->id,
                    'monto_cents' => $montoAplicar,
                    'saldo_restante_cents' => $nuevoSaldo,
                ];
            }

            $excedente = $montoTotalPago - $sumaSolicitada;
            $saldoFavorAplicado = 0;

            if ($excedente > 0 && $enviarExcedenteASaldoFavor && $firstClienteId !== null) {
                $cliente = Cliente::query()->lockForUpdate()->find($firstClienteId);
                if ($cliente !== null) {
                    $cliente->increment('saldo_favor_cents', $excedente);
                    $saldoFavorAplicado = $excedente;

                    PagoAplicacion::query()->create([
                        'empresa_id' => $pago->empresa_id,
                        'pago_recibido_id' => $pago->id,
                        'deuda_id' => null,
                        'cliente_id' => $cliente->id,
                        'monto_aplicado_cents' => $excedente,
                        'tipo' => 'saldo_favor',
                        'usuario_id' => $userId,
                        'notas' => 'Excedente acreditado como saldo a favor del cliente.',
                    ]);
                }
            }

            Deuda::query()
                ->where('empresa_id', $pago->empresa_id)
                ->where('empate_pago_id', $pago->id)
                ->update([
                    'estado' => DeudaEstado::Pendiente->value,
                    'empate_pago_id' => null,
                    'updated_at' => now(),
                ]);

            $pago->forceFill([
                'estado' => PagoEstado::Asignado,
                'deuda_id' => $firstDeudaId,
                'monto_aplicado_cents' => $sumaSolicitada + $saldoFavorAplicado,
                'monto_disponible_cents' => max(0, $montoTotalPago - $sumaSolicitada - $saldoFavorAplicado),
                'resuelto_por' => $userId,
                'resuelto_at' => now(),
            ])->save();

            if ($guardarAlias && $firstClienteId !== null && $pago->pagador_normalizado !== null && $pago->pagador_normalizado !== '') {
                ClienteAlias::query()->firstOrCreate(
                    [
                        'empresa_id' => $pago->empresa_id,
                        'cliente_id' => $firstClienteId,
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
                'deuda_id' => $firstDeudaId,
                'usuario_id' => $userId,
                'accion' => count($detalleAplicado) > 1 ? HistorialAccion::AplicarMultiple : HistorialAccion::AplicarParcial,
                'motivo' => 'Distribucion manual en libro mayor N:M.',
                'estado_anterior' => ['pago_estado' => PagoEstado::EnRevision->value],
                'estado_nuevo' => [
                    'pago_estado' => PagoEstado::Asignado->value,
                    'aplicaciones' => $detalleAplicado,
                    'saldo_favor_cents' => $saldoFavorAplicado,
                ],
            ]);

            return $pago->fresh(['deuda.cliente', 'cuentaReceptora', 'aplicaciones']);
        });
    }

    public function ignorarPago(string $pagoId, string $userId, string $motivo): PagoRecibido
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

    public function deshacerPago(string $pagoId, string $userId, ?string $motivo = null): PagoRecibido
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

            $aplicaciones = PagoAplicacion::query()
                ->where('pago_recibido_id', $pago->id)
                ->whereIn('tipo', ['aplicacion', 'saldo_favor'])
                ->get();

            if ($aplicaciones->isNotEmpty()) {
                foreach ($aplicaciones as $aplicacion) {
                    if ($aplicacion->tipo === 'aplicacion' && $aplicacion->deuda_id !== null) {
                        $deuda = Deuda::query()->lockForUpdate()->find($aplicacion->deuda_id);
                        if ($deuda !== null) {
                            $nuevoPagado = max(0, $deuda->monto_pagado_cents - $aplicacion->monto_aplicado_cents);
                            $nuevoSaldo = max(0, $deuda->monto_cents - $nuevoPagado);

                            $deuda->forceFill([
                                'estado' => $nuevoPagado > 0 ? DeudaEstado::ParcialmentePagada : DeudaEstado::Pendiente,
                                'monto_pagado_cents' => $nuevoPagado,
                                'saldo_pendiente_cents' => $nuevoSaldo,
                                'pago_asignado_id' => $deuda->pago_asignado_id === $pago->id ? null : $deuda->pago_asignado_id,
                                'pagada_at' => null,
                            ])->save();
                        }
                    } elseif ($aplicacion->tipo === 'saldo_favor' && $aplicacion->cliente_id !== null) {
                        $cliente = Cliente::query()->lockForUpdate()->find($aplicacion->cliente_id);
                        if ($cliente !== null) {
                            $cliente->forceFill([
                                'saldo_favor_cents' => max(0, $cliente->saldo_favor_cents - $aplicacion->monto_aplicado_cents),
                            ])->save();
                        }
                    }

                    $aplicacion->forceFill(['tipo' => 'reversion'])->save();
                }
            } elseif (in_array($pago->estado, [PagoEstado::Asignado, PagoEstado::AutoConciliado], true) && $deudaId !== null) {
                $deuda = Deuda::query()->lockForUpdate()->find($deudaId);

                if ($deuda !== null) {
                    $estadoAnterior['deuda_estado'] = $deuda->estado->value;
                    $deuda->forceFill([
                        'estado' => DeudaEstado::Pendiente,
                        'monto_pagado_cents' => 0,
                        'saldo_pendiente_cents' => $deuda->monto_cents,
                        'pago_asignado_id' => null,
                        'pagada_at' => null,
                    ])->save();
                }
            }

            $pago->forceFill([
                'estado' => PagoEstado::EnRevision,
                'deuda_id' => null,
                'monto_aplicado_cents' => 0,
                'monto_disponible_cents' => (int) ($pago->monto_cents ?? 0),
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

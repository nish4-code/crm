<?php

namespace App\Jobs;

use App\Enums\AvisoEstado;
use App\Models\AvisoCrudo;
use App\Services\Reconciliation\ReconciliationEngine;
use App\Support\EmpresaContext;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class ProcessAvisoCrudoJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 4;

    public int $maxExceptions = 3;

    public function __construct(
        public readonly string $avisoCrudoId,
    ) {}

    public function backoff(): array
    {
        return [10, 60, 300];
    }

    public function handle(ReconciliationEngine $engine): void
    {
        $aviso = AvisoCrudo::withoutGlobalScope('empresa')
            ->with('cuentaReceptora')
            ->find($this->avisoCrudoId);

        if ($aviso === null || $aviso->pagoRecibido()->withoutGlobalScope('empresa')->exists()) {
            return;
        }

        try {
            EmpresaContext::runWith($aviso->empresa_id, function () use ($engine, $aviso): void {
                $engine->processAviso($aviso);
            });
        } catch (Throwable $exception) {
            $aviso->forceFill([
                'estado_proceso' => AvisoEstado::ErrorSistema,
                'error_detalle' => $exception->getMessage(),
                'procesado_at' => now(),
            ])->save();

            throw $exception;
        }
    }
}

<?php

namespace App\DTOs;

use App\Enums\MotivoRevision;
use App\Enums\PagoEstado;
use App\Models\PagoRecibido;

final readonly class ReconciliationResult
{
    public function __construct(
        public PagoRecibido $pago,
        public PagoEstado $estado,
        public ?MotivoRevision $motivoRevision = null,
        public ?string $deudaId = null,
    ) {}
}

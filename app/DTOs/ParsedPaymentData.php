<?php

namespace App\DTOs;

final readonly class ParsedPaymentData
{
    public function __construct(
        public ?string $pagadorRaw,
        public ?string $pagadorNormalizado,
        public ?int $montoCents,
        public ?string $codigoSeguridad,
    ) {}

    public function isValid(): bool
    {
        return $this->pagadorNormalizado !== null
            && $this->pagadorNormalizado !== ''
            && $this->montoCents !== null
            && $this->montoCents > 0;
    }
}

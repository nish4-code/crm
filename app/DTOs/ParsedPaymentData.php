<?php

namespace App\DTOs;

final readonly class ParsedPaymentData
{
    public function __construct(
        public ?string $payerRaw,
        public ?string $payerNormalized,
        public ?int $amountCents,
        public ?string $securityCode,
    ) {}

    public function isValid(): bool
    {
        return $this->payerNormalized !== null
            && $this->payerNormalized !== ''
            && $this->amountCents !== null
            && $this->amountCents > 0;
    }
}

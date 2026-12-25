<?php

namespace App\DTOs;

use App\Enums\PaymentStatus;
use App\Enums\ReviewReason;
use App\Models\ReceivedPayment;

final readonly class ReconciliationResult
{
    public function __construct(
        public ReceivedPayment $payment,
        public PaymentStatus $status,
        public ?ReviewReason $reviewReason = null,
        public ?string $debtId = null,
    ) {}
}

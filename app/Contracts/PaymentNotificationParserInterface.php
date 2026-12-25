<?php

namespace App\Contracts;

use App\DTOs\ParsedPaymentData;

interface PaymentNotificationParserInterface
{
    public function provider(): string;

    public function parse(string $titulo, string $cuerpo): ParsedPaymentData;
}

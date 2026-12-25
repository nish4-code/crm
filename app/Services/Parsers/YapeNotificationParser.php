<?php

namespace App\Services\Parsers;

use App\Contracts\PaymentNotificationParserInterface;
use App\DTOs\ParsedPaymentData;
use App\Services\Reconciliation\AliasNormalizer;
use App\Support\MoneyParser;
use InvalidArgumentException;

final class YapeNotificationParser implements PaymentNotificationParserInterface
{
    public function __construct(
        private readonly AliasNormalizer $normalizer,
    ) {}

    public function provider(): string
    {
        return 'yape';
    }

    public function parse(string $title, string $body): ParsedPaymentData
    {
        $text = trim($body);

        if ($text === '') {
            return new ParsedPaymentData(null, null, null, null);
        }

        $pattern = '/^(.+?)\s+te\s+envi[oó]\s+un\s+pago\s+por\s+S\/\s*([\d,]+(?:\.\d{1,2})?)/iu';

        if (! preg_match($pattern, $text, $matches)) {
            return new ParsedPaymentData(null, null, null, null);
        }

        $payerRaw = trim(preg_replace('/^¡?yape!\s+/iu', '', $matches[1]) ?? $matches[1]);
        $payerNormalized = $this->normalizer->normalize($payerRaw);

        try {
            $amountCents = MoneyParser::solesToCents($matches[2]);
        } catch (InvalidArgumentException) {
            return new ParsedPaymentData($payerRaw, $payerNormalized, null, null);
        }

        if ($amountCents <= 0) {
            return new ParsedPaymentData($payerRaw, $payerNormalized, null, null);
        }

        $securityCode = null;
        if (preg_match('/c[oó]d\.?\s*de\s*seguridad\s*es:\s*(\d{3,6})/iu', $text, $codeMatches)) {
            $securityCode = $codeMatches[1];
        }

        return new ParsedPaymentData(
            payerRaw: $payerRaw,
            payerNormalized: $payerNormalized,
            amountCents: $amountCents,
            securityCode: $securityCode,
        );
    }
}

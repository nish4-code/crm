<?php

namespace App\Services\Parsers;

use App\Contracts\PaymentNotificationParserInterface;
use App\DTOs\ParsedPaymentData;
use App\Services\Reconciliation\AliasNormalizer;
use App\Support\MoneyParser;
use InvalidArgumentException;

final class PlinNotificationParser implements PaymentNotificationParserInterface
{
    public function __construct(
        private readonly AliasNormalizer $normalizer,
    ) {}

    public function provider(): string
    {
        return 'plin';
    }

    public function parse(string $title, string $body): ParsedPaymentData
    {
        $text = trim($body);

        if ($text === '') {
            return new ParsedPaymentData(null, null, null, null);
        }

        $patterns = [
            '/^(?:¡?plin!?\s+)?(.+?)\s+te\s+(?:pline[oó]|envi[oó](?:\s+un\s+pago)?)\s+(?:por\s+)?S\/\s*([\d,]+(?:\.\d{1,2})?)/iu',
            '/recibiste\s+un\s+(?:plin|pago)\s+de\s+(.+?)\s+por\s+S\/\s*([\d,]+(?:\.\d{1,2})?)/iu',
            '/(.+?)\s+te\s+envi[oó]\s+S\/\s*([\d,]+(?:\.\d{1,2})?)\s+por\s+plin/iu',
        ];

        foreach ($patterns as $pattern) {
            if (! preg_match($pattern, $text, $matches)) {
                continue;
            }

            $payerRaw = trim($matches[1]);
            $payerNormalized = $this->normalizer->normalize($payerRaw);

            try {
                $amountCents = MoneyParser::solesToCents($matches[2]);
            } catch (InvalidArgumentException) {
                continue;
            }

            if ($amountCents <= 0) {
                continue;
            }

            return new ParsedPaymentData(
                payerRaw: $payerRaw,
                payerNormalized: $payerNormalized,
                amountCents: $amountCents,
                securityCode: null,
            );
        }

        return new ParsedPaymentData(null, null, null, null);
    }
}

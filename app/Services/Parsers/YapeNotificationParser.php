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

    public function parse(string $titulo, string $cuerpo): ParsedPaymentData
    {
        $text = trim($cuerpo);

        if ($text === '') {
            return new ParsedPaymentData(null, null, null, null);
        }

        $pattern = '/^(.+?)\s+te\s+envi[oó]\s+un\s+pago\s+por\s+S\/\s*([\d,]+(?:\.\d{1,2})?)/iu';

        if (! preg_match($pattern, $text, $matches)) {
            return new ParsedPaymentData(null, null, null, null);
        }

        $pagadorRaw = trim(preg_replace('/^¡?yape!\s+/iu', '', $matches[1]) ?? $matches[1]);
        $pagadorNormalizado = $this->normalizer->normalize($pagadorRaw);

        try {
            $montoCents = MoneyParser::solesToCents($matches[2]);
        } catch (InvalidArgumentException) {
            return new ParsedPaymentData($pagadorRaw, $pagadorNormalizado, null, null);
        }

        if ($montoCents <= 0) {
            return new ParsedPaymentData($pagadorRaw, $pagadorNormalizado, null, null);
        }

        $codigoSeguridad = null;
        if (preg_match('/c[oó]d\.?\s*de\s*seguridad\s*es:\s*(\d{3,6})/iu', $text, $codeMatches)) {
            $codigoSeguridad = $codeMatches[1];
        }

        return new ParsedPaymentData(
            pagadorRaw: $pagadorRaw,
            pagadorNormalizado: $pagadorNormalizado,
            montoCents: $montoCents,
            codigoSeguridad: $codigoSeguridad,
        );
    }
}

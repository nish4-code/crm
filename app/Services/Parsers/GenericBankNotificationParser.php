<?php

namespace App\Services\Parsers;

use App\Contracts\PaymentNotificationParserInterface;
use App\DTOs\ParsedPaymentData;
use App\Services\Reconciliation\AliasNormalizer;
use App\Support\MoneyParser;
use InvalidArgumentException;

final class GenericBankNotificationParser implements PaymentNotificationParserInterface
{
    public function __construct(
        private readonly AliasNormalizer $normalizer,
        private readonly string $providerName = 'otro',
    ) {}

    public function provider(): string
    {
        return $this->providerName;
    }

    public function parse(string $titulo, string $cuerpo): ParsedPaymentData
    {
        $text = trim($cuerpo);

        if ($text === '') {
            return new ParsedPaymentData(null, null, null, null);
        }

        $patterns = [
            '/^(.+?)\s+te\s+envi[oó]\s+(?:un\s+pago\s+por|una\s+transferencia\s+por)?\s*S\/\s*([\d,]+(?:\.\d{1,2})?)/iu',
            '/recibiste\s+(?:una\s+transferencia|un\s+pago|un\s+abono)\s+de\s+(.+?)\s+por\s+S\/\s*([\d,]+(?:\.\d{1,2})?)/iu',
            '/abono\s+de\s+S\/\s*([\d,]+(?:\.\d{1,2})?)\s+de\s+(.+?)(?:\.|$)/iu',
        ];

        foreach ($patterns as $index => $pattern) {
            if (! preg_match($pattern, $text, $matches)) {
                continue;
            }

            $rawPayer = $index === 2 ? trim($matches[2]) : trim($matches[1]);
            $rawAmount = $index === 2 ? $matches[1] : $matches[2];
            $pagadorRaw = trim(preg_replace('/^¡?(?:yape|plin|bcp|bbva|interbank|scotiabank)!?\s+/iu', '', $rawPayer) ?? $rawPayer);
            $pagadorNormalizado = $this->normalizer->normalize($pagadorRaw);

            try {
                $montoCents = MoneyParser::solesToCents($rawAmount);
            } catch (InvalidArgumentException) {
                continue;
            }

            if ($montoCents <= 0) {
                continue;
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

        return new ParsedPaymentData(null, null, null, null);
    }
}

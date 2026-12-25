<?php

namespace App\Support;

use InvalidArgumentException;

final class MoneyParser
{
    public static function solesToCents(string $amount): int
    {
        $cleaned = preg_replace('/[\s,]/', '', trim($amount));

        if ($cleaned === null || ! preg_match('/^\d+(?:\.(\d{1,2}))?$/', $cleaned, $matches)) {
            throw new InvalidArgumentException('Formato de monto invalido.');
        }

        $parts = explode('.', $cleaned);
        $integerPart = (int) $parts[0];
        $decimalPart = isset($parts[1]) ? (int) str_pad($parts[1], 2, '0', STR_PAD_RIGHT) : 0;

        return ($integerPart * 100) + $decimalPart;
    }

    public static function formatCents(?int $cents): string
    {
        if ($cents === null) {
            return 'S/ 0.00';
        }

        $negative = $cents < 0;
        $absolute = abs($cents);
        $integerPart = intdiv($absolute, 100);
        $decimalPart = str_pad((string) ($absolute % 100), 2, '0', STR_PAD_LEFT);
        $formattedInteger = number_format($integerPart, 0, '.', ',');

        return ($negative ? '-S/ ' : 'S/ ').$formattedInteger.'.'.$decimalPart;
    }
}

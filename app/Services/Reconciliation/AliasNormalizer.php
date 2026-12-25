<?php

namespace App\Services\Reconciliation;

use Normalizer;

final class AliasNormalizer
{
    public function normalize(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim($value);

        if ($trimmed === '') {
            return null;
        }

        $lowercased = mb_strtolower($trimmed, 'UTF-8');

        if (class_exists(Normalizer::class)) {
            $decomposed = Normalizer::normalize($lowercased, Normalizer::FORM_D);
            if ($decomposed !== false) {
                $lowercased = preg_replace('/\p{Mn}+/u', '', $decomposed) ?? $lowercased;
            }
        }

        $replaced = strtr($lowercased, [
            'á' => 'a',
            'é' => 'e',
            'í' => 'i',
            'ó' => 'o',
            'ú' => 'u',
            'ü' => 'u',
            'ñ' => 'n',
        ]);

        $collapsed = preg_replace('/\s+/u', ' ', $replaced) ?? $replaced;
        $result = trim($collapsed);

        return $result === '' ? null : $result;
    }
}

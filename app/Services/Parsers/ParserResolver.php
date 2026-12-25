<?php

namespace App\Services\Parsers;

use App\Contracts\PaymentNotificationParserInterface;
use App\Services\Reconciliation\AliasNormalizer;

final class ParserResolver
{
    public function __construct(
        private readonly YapeNotificationParser $yapeParser,
        private readonly PlinNotificationParser $plinParser,
        private readonly AliasNormalizer $normalizer,
    ) {}

    public function resolve(string $proveedor): PaymentNotificationParserInterface
    {
        $key = strtolower(trim($proveedor));

        return match ($key) {
            'yape' => $this->yapeParser,
            'plin' => $this->plinParser,
            default => new GenericBankNotificationParser($this->normalizer, $key !== '' ? $key : 'otro'),
        };
    }
}

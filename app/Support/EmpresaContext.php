<?php

namespace App\Support;

use Illuminate\Support\Facades\Auth;

final class EmpresaContext
{
    private static ?int $empresaId = null;

    public static function set(?int $empresaId): void
    {
        self::$empresaId = $empresaId;
    }

    public static function get(): ?int
    {
        if (self::$empresaId !== null) {
            return self::$empresaId;
        }

        $user = Auth::user();

        return $user?->empresa_id;
    }

    public static function clear(): void
    {
        self::$empresaId = null;
    }

    public static function runWith(int $empresaId, callable $callback): mixed
    {
        $previous = self::$empresaId;
        self::$empresaId = $empresaId;

        try {
            return $callback();
        } finally {
            self::$empresaId = $previous;
        }
    }
}

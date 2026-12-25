<?php

namespace App\Support;

use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Throwable;

final class EmpresaContext
{
    private static ?int $empresaId = null;

    public static function set(?int $empresaId): void
    {
        self::$empresaId = $empresaId;
        self::syncDatabaseSession($empresaId);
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
        self::syncDatabaseSession(null);
    }

    public static function runWith(int $empresaId, callable $callback): mixed
    {
        $previous = self::$empresaId;
        self::set($empresaId);

        try {
            return $callback();
        } finally {
            self::set($previous);
        }
    }

    private static function syncDatabaseSession(?int $empresaId): void
    {
        try {
            if (DB::getDriverName() === 'pgsql') {
                DB::select("select set_config('app.empresa_id', ?, false)", [$empresaId !== null ? (string) $empresaId : '']);
            }
        } catch (Throwable) {
        }
    }
}

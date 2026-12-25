<?php

namespace App\Support;

use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Throwable;

final class CompanyContext
{
    private static ?string $companyId = null;

    public static function set(?string $companyId): void
    {
        self::$companyId = $companyId;
        self::syncDatabaseSession($companyId);
    }

    public static function get(): ?string
    {
        if (self::$companyId !== null) {
            return self::$companyId;
        }

        $user = Auth::user();

        return $user?->company_id;
    }

    public static function clear(): void
    {
        self::$companyId = null;
        self::syncDatabaseSession(null);
    }

    public static function runWith(string $companyId, callable $callback): mixed
    {
        $previous = self::$companyId;
        self::set($companyId);

        try {
            return $callback();
        } finally {
            self::set($previous);
        }
    }

    private static function syncDatabaseSession(?string $companyId): void
    {
        try {
            if (DB::getDriverName() === 'pgsql') {
                DB::select("select set_config('app.current_company_id', ?, false)", [$companyId ?? '']);
            }
        } catch (Throwable) {
        }
    }
}

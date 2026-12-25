<?php

namespace App\Providers;

use App\Models\Dispositivo;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void {}

    public function boot(): void
    {
        RateLimiter::for('dispositivo-avisos', function (Request $request): Limit {
            $dispositivo = $request->attributes->get('dispositivo');
            $key = $dispositivo instanceof Dispositivo
                ? 'dispositivo:'.$dispositivo->id
                : 'ip:'.$request->ip();

            return Limit::perMinute(60)->by($key);
        });
    }
}

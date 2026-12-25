<?php

namespace App\Providers;

use App\Auth\UuidEloquentUserProvider;
use App\Models\Dispositivo;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void {}

    public function boot(): void
    {
        Auth::provider('eloquent', function ($app, array $config): UuidEloquentUserProvider {
            return new UuidEloquentUserProvider($app['hash'], $config['model']);
        });

        RateLimiter::for('dispositivo-avisos', function (Request $request): Limit {
            $dispositivo = $request->attributes->get('dispositivo');
            $key = $dispositivo instanceof Dispositivo
                ? 'dispositivo:'.$dispositivo->id
                : 'ip:'.$request->ip();

            return Limit::perMinute(60)->by($key);
        });
    }
}

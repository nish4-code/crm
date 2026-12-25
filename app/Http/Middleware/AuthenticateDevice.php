<?php

namespace App\Http\Middleware;

use App\Models\Device;
use App\Support\CompanyContext;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

final class AuthenticateDevice
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();

        if ($token === null || $token === '') {
            return response()->json(['message' => 'Token de dispositivo requerido.'], 401);
        }

        $hash = hash('sha256', $token);

        $device = Device::withoutGlobalScope('company')
            ->with(['receivingAccount', 'company'])
            ->where('api_key_hash', $hash)
            ->where('is_active', true)
            ->first();

        if ($device === null || ! $device->receivingAccount?->is_active || ! $device->company?->is_active) {
            return response()->json(['message' => 'Dispositivo no autorizado o inactivo.'], 401);
        }

        if (Cache::add('device:ping:'.$device->id, true, now()->addSeconds(60))) {
            Device::withoutGlobalScope('company')
                ->whereKey($device->id)
                ->update(['last_ping_at' => now()]);
        }

        CompanyContext::set($device->company_id);
        $request->attributes->set('device', $device);

        try {
            return $next($request);
        } finally {
            CompanyContext::clear();
        }
    }
}

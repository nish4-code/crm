<?php

namespace App\Http\Middleware;

use App\Models\Dispositivo;
use App\Support\EmpresaContext;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

final class AuthenticateDispositivo
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();

        if ($token === null || $token === '') {
            return response()->json(['message' => 'Token de dispositivo requerido.'], 401);
        }

        $hash = hash('sha256', $token);

        $dispositivo = Dispositivo::withoutGlobalScope('empresa')
            ->with(['cuentaReceptora', 'empresa'])
            ->where('api_key_hash', $hash)
            ->where('activo', true)
            ->first();

        if ($dispositivo === null || ! $dispositivo->cuentaReceptora?->activo || ! $dispositivo->empresa?->activo) {
            return response()->json(['message' => 'Dispositivo no autorizado o inactivo.'], 401);
        }

        if (Cache::add('dispositivo:ping:'.$dispositivo->id, true, now()->addSeconds(60))) {
            Dispositivo::withoutGlobalScope('empresa')
                ->whereKey($dispositivo->id)
                ->update(['ultimo_ping_at' => now()]);
        }

        EmpresaContext::set($dispositivo->empresa_id);
        $request->attributes->set('dispositivo', $dispositivo);

        try {
            return $next($request);
        } finally {
            EmpresaContext::clear();
        }
    }
}

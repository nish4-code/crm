<?php

namespace App\Http\Middleware;

use App\Models\Dispositivo;
use App\Support\EmpresaContext;
use Closure;
use Illuminate\Http\Request;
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
            ->with('cuentaReceptora')
            ->where('api_key_hash', $hash)
            ->where('activo', true)
            ->first();

        if ($dispositivo === null || ! $dispositivo->cuentaReceptora?->activo) {
            return response()->json(['message' => 'Dispositivo no autorizado o inactivo.'], 401);
        }

        $dispositivo->forceFill(['ultimo_ping_at' => now()])->save();

        EmpresaContext::set($dispositivo->empresa_id);
        $request->attributes->set('dispositivo', $dispositivo);

        try {
            return $next($request);
        } finally {
            EmpresaContext::clear();
        }
    }
}

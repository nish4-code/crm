<?php

namespace App\Http\Middleware;

use App\Models\ApiTokenEmpresa;
use App\Models\Empresa;
use App\Support\EmpresaContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class AuthenticateEmpresaApi
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();

        if ($token === null || $token === '') {
            return response()->json(['message' => 'Token de API requerido.'], 401);
        }

        $hash = hash('sha256', $token);

        $record = ApiTokenEmpresa::withoutGlobalScope('empresa')
            ->where('token_hash', $hash)
            ->where('activo', true)
            ->first();

        if ($record === null) {
            return response()->json(['message' => 'Token de API inválido o revocado.'], 401);
        }

        $empresa = Empresa::query()->whereKey($record->empresa_id)->where('activo', true)->first();
        if ($empresa === null) {
            return response()->json(['message' => 'Empresa inactiva.'], 403);
        }

        ApiTokenEmpresa::withoutGlobalScope('empresa')
            ->whereKey($record->id)
            ->update(['ultimo_uso_at' => now()]);

        EmpresaContext::set($record->empresa_id);
        $request->attributes->set('api_token', $record);

        try {
            return $next($request);
        } finally {
            EmpresaContext::clear();
        }
    }
}

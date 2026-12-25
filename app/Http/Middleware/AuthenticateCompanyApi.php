<?php

namespace App\Http\Middleware;

use App\Models\Company;
use App\Models\CompanyApiToken;
use App\Support\CompanyContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class AuthenticateCompanyApi
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();

        if ($token === null || $token === '') {
            return response()->json(['message' => 'Token de API requerido.'], 401);
        }

        $hash = hash('sha256', $token);

        $record = CompanyApiToken::withoutGlobalScope('company')
            ->where('token_hash', $hash)
            ->where('is_active', true)
            ->first();

        if ($record === null) {
            return response()->json(['message' => 'Token de API inválido o revocado.'], 401);
        }

        $company = Company::query()->whereKey($record->company_id)->where('is_active', true)->first();
        if ($company === null) {
            return response()->json(['message' => 'Empresa inactiva.'], 403);
        }

        CompanyApiToken::withoutGlobalScope('company')
            ->whereKey($record->id)
            ->update(['last_used_at' => now()]);

        CompanyContext::set($record->company_id);
        $request->attributes->set('api_token', $record);

        try {
            return $next($request);
        } finally {
            CompanyContext::clear();
        }
    }
}

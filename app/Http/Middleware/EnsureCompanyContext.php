<?php

namespace App\Http\Middleware;

use App\Support\CompanyContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class EnsureCompanyContext
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user === null || $user->company_id === null || ! $user->is_active || ! $user->company?->is_active) {
            abort(403, 'Usuario sin empresa activa.');
        }

        CompanyContext::set($user->company_id);

        try {
            return $next($request);
        } finally {
            CompanyContext::clear();
        }
    }
}

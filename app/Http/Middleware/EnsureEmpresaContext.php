<?php

namespace App\Http\Middleware;

use App\Support\EmpresaContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class EnsureEmpresaContext
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user === null || $user->empresa_id === null || ! $user->activo || ! $user->empresa?->activo) {
            abort(403, 'Usuario sin empresa activa.');
        }

        EmpresaContext::set($user->empresa_id);

        try {
            return $next($request);
        } finally {
            EmpresaContext::clear();
        }
    }
}

<?php

namespace App\Http\Middleware;

use App\Enums\PagoEstado;
use App\Models\PagoRecibido;
use App\Support\EmpresaContext;
use App\Support\RolePermissions;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function share(Request $request): array
    {
        $user = $request->user();
        $pendingReviewCount = 0;

        if ($user !== null && $user->empresa_id !== null) {
            $pendingReviewCount = EmpresaContext::runWith($user->empresa_id, fn (): int => PagoRecibido::query()
                ->where('estado', PagoEstado::EnRevision)
                ->count());
        }

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'rol' => $user->rol,
                    'permisos' => RolePermissions::forRole($user->rol),
                    'densidad_tabla' => $user->densidad_tabla ?? 'comoda',
                    'empresa_id' => $user->empresa_id,
                    'empresa_nombre' => $user->empresa?->nombre,
                ] : null,
            ],
            'nav' => [
                'pending_review_count' => $pendingReviewCount,
            ],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'undo_pago_id' => fn () => $request->session()->get('undo_pago_id'),
                'generated_token' => fn () => $request->session()->get('generated_token'),
                'generated_device_name' => fn () => $request->session()->get('generated_device_name'),
                'import_summary' => fn () => $request->session()->get('import_summary'),
            ],
        ];
    }
}

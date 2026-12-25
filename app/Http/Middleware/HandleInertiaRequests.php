<?php

namespace App\Http\Middleware;

use App\Enums\PaymentStatus;
use App\Models\ReceivedPayment;
use App\Support\CompanyContext;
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

        if ($user !== null && $user->company_id !== null) {
            $pendingReviewCount = CompanyContext::runWith($user->company_id, fn (): int => ReceivedPayment::query()
                ->where('status', PaymentStatus::InReview)
                ->count());
        }

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $user->role,
                    'permissions' => RolePermissions::forRole($user->role),
                    'table_density' => $user->table_density ?? 'comfortable',
                    'company_id' => $user->company_id,
                    'company_name' => $user->company?->name,
                    'panel_theme' => $user->company?->panel_theme ?? 'cobalt',
                ] : null,
            ],
            'nav' => [
                'pending_review_count' => $pendingReviewCount,
            ],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'undo_payment_id' => fn () => $request->session()->get('undo_payment_id'),
                'generated_token' => fn () => $request->session()->get('generated_token'),
                'generated_device_name' => fn () => $request->session()->get('generated_device_name'),
                'import_summary' => fn () => $request->session()->get('import_summary'),
            ],
        ];
    }
}

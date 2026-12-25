<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user()->load(['company:id,name,tax_id,saas_plan,is_active', 'branch:id,name,code']);
        $currentSessionId = $request->session()->getId();

        $sessions = [];
        if (Schema::hasTable('sessions')) {
            $sessions = DB::table('sessions')
                ->where('user_id', $user->id)
                ->orderByDesc('last_activity')
                ->limit(10)
                ->get()
                ->map(fn ($s): array => [
                    'id' => $s->id,
                    'ip_address' => $s->ip_address ?? '-',
                    'user_agent' => $this->summarizeAgent((string) ($s->user_agent ?? '')),
                    'last_activity' => CarbonImmutable::createFromTimestamp((int) $s->last_activity, 'America/Lima')
                        ->format('Y-m-d H:i'),
                    'is_current' => $s->id === $currentSessionId,
                ])
                ->all();
        }

        return Inertia::render('Profile/Index', [
            'profile' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'table_density' => $user->table_density ?? 'comfortable',
                'company_name' => $user->company?->name ?? '-',
                'company_plan' => $user->company?->saas_plan ?? 'enterprise',
                'branch_name' => $user->branch?->name ?? 'Principal',
            ],
            'sessions' => $sessions,
        ]);
    }

    public function updateDetails(Request $request): RedirectResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:150', Rule::unique('users', 'email')->ignore($user->id)],
            'table_density' => ['required', 'in:comfortable,compact'],
        ]);

        $user->update([
            'name' => trim($validated['name']),
            'email' => strtolower(trim($validated['email'])),
            'table_density' => $validated['table_density'],
        ]);

        return back()->with('success', 'Perfil y preferencias actualizados.');
    }

    public function updatePassword(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $request->user()->update([
            'password' => Hash::make($validated['password']),
        ]);

        return back()->with('success', 'Contraseña actualizada correctamente.');
    }

    public function closeOtherSessions(Request $request): RedirectResponse
    {
        if (Schema::hasTable('sessions')) {
            DB::table('sessions')
                ->where('user_id', $request->user()->id)
                ->where('id', '!=', $request->session()->getId())
                ->delete();
        }

        return back()->with('success', 'Se cerraron las demás sesiones activas.');
    }

    private function summarizeAgent(string $ua): string
    {
        if ($ua === '') {
            return 'Navegador desconocido';
        }

        $browser = 'Navegador';
        if (str_contains($ua, 'Edg')) {
            $browser = 'Edge';
        } elseif (str_contains($ua, 'Chrome')) {
            $browser = 'Chrome';
        } elseif (str_contains($ua, 'Firefox')) {
            $browser = 'Firefox';
        } elseif (str_contains($ua, 'Safari')) {
            $browser = 'Safari';
        }

        $os = 'Escritorio';
        if (str_contains($ua, 'Android')) {
            $os = 'Android';
        } elseif (str_contains($ua, 'iPhone') || str_contains($ua, 'iPad')) {
            $os = 'iOS';
        } elseif (str_contains($ua, 'Windows')) {
            $os = 'Windows';
        } elseif (str_contains($ua, 'Mac OS')) {
            $os = 'macOS';
        } elseif (str_contains($ua, 'Linux')) {
            $os = 'Linux';
        }

        return "{$browser} en {$os}";
    }
}

<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Empresa;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class SuperadminController extends Controller
{
    public function index(): Response
    {
        $empresas = Empresa::query()
            ->withCount(['users', 'clientes', 'dispositivos'])
            ->orderBy('nombre')
            ->get()
            ->map(fn (Empresa $e): array => [
                'id' => $e->id,
                'nombre' => $e->nombre,
                'slug' => $e->slug,
                'ruc' => $e->ruc,
                'plan_saas' => $e->plan_saas ?? 'empresarial',
                'limite_clientes' => (int) ($e->limite_clientes ?? 50000),
                'limite_dispositivos' => (int) ($e->limite_dispositivos ?? 20),
                'activo' => $e->activo,
                'users_count' => $e->users_count,
                'clientes_count' => $e->clientes_count,
                'dispositivos_count' => $e->dispositivos_count,
            ]);

        return Inertia::render('Superadmin/Index', [
            'empresas' => $empresas,
        ]);
    }

    public function storeEmpresa(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'nombre' => ['required', 'string', 'max:150'],
            'ruc' => ['nullable', 'string', 'max:15'],
            'plan_saas' => ['required', 'in:basico,profesional,empresarial'],
            'limite_clientes' => ['required', 'integer', 'min:10'],
            'limite_dispositivos' => ['required', 'integer', 'min:1'],
            'admin_name' => ['required', 'string', 'max:150'],
            'admin_email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'admin_password' => ['required', 'string', 'min:8'],
        ]);

        DB::transaction(function () use ($validated): void {
            $slugBase = Str::slug($validated['nombre']);
            $slug = $slugBase;
            $counter = 1;
            while (Empresa::query()->where('slug', $slug)->exists()) {
                $slug = $slugBase.'-'.$counter++;
            }

            $empresa = Empresa::query()->create([
                'nombre' => $validated['nombre'],
                'slug' => $slug,
                'ruc' => $validated['ruc'] ?? null,
                'plan_saas' => $validated['plan_saas'],
                'limite_clientes' => (int) $validated['limite_clientes'],
                'limite_dispositivos' => (int) $validated['limite_dispositivos'],
                'activo' => true,
            ]);

            User::query()->create([
                'empresa_id' => $empresa->id,
                'name' => $validated['admin_name'],
                'email' => strtolower(trim($validated['admin_email'])),
                'password' => Hash::make($validated['admin_password']),
                'rol' => 'admin',
                'activo' => true,
            ]);
        });

        return back()->with('success', 'Nueva empresa cliente creada con su administrador.');
    }

    public function toggleEmpresa(Request $request, Empresa $empresa): RedirectResponse
    {
        if ($empresa->activo && $request->user()?->empresa_id === $empresa->id) {
            return back()->with('error', 'No puedes suspender tu propia empresa activa.');
        }

        $empresa->update(['activo' => ! $empresa->activo]);

        return back()->with('success', $empresa->activo ? 'Empresa reactivada.' : 'Empresa suspendida.');
    }
}

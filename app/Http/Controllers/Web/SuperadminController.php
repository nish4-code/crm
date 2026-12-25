<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Company;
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
        $companies = Company::query()
            ->withCount(['users', 'clients', 'devices'])
            ->orderBy('name')
            ->get()
            ->map(fn (Company $c): array => [
                'id' => $c->id,
                'name' => $c->name,
                'slug' => $c->slug,
                'tax_id' => $c->tax_id,
                'saas_plan' => $c->saas_plan ?? 'enterprise',
                'client_limit' => (int) ($c->client_limit ?? 50000),
                'device_limit' => (int) ($c->device_limit ?? 20),
                'is_active' => $c->is_active,
                'users_count' => $c->users_count,
                'clients_count' => $c->clients_count,
                'devices_count' => $c->devices_count,
            ]);

        return Inertia::render('Superadmin/Index', [
            'companies' => $companies,
        ]);
    }

    public function storeCompany(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'tax_id' => ['nullable', 'string', 'max:20'],
            'saas_plan' => ['required', 'in:basic,professional,enterprise'],
            'client_limit' => ['required', 'integer', 'min:10'],
            'device_limit' => ['required', 'integer', 'min:1'],
            'admin_name' => ['required', 'string', 'max:150'],
            'admin_email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'admin_password' => ['required', 'string', 'min:8'],
        ]);

        DB::transaction(function () use ($validated): void {
            $slugBase = Str::slug($validated['name']);
            $slug = $slugBase;
            $counter = 1;
            while (Company::query()->where('slug', $slug)->exists()) {
                $slug = $slugBase.'-'.$counter++;
            }

            $company = Company::query()->create([
                'name' => $validated['name'],
                'slug' => $slug,
                'tax_id' => $validated['tax_id'] ?? null,
                'saas_plan' => $validated['saas_plan'],
                'client_limit' => (int) $validated['client_limit'],
                'device_limit' => (int) $validated['device_limit'],
                'is_active' => true,
            ]);

            User::query()->create([
                'company_id' => $company->id,
                'name' => $validated['admin_name'],
                'email' => strtolower(trim($validated['admin_email'])),
                'password' => Hash::make($validated['admin_password']),
                'role' => 'admin',
                'is_active' => true,
            ]);
        });

        return back()->with('success', 'Nueva empresa cliente creada con su administrador.');
    }

    public function toggleCompany(Request $request, Company $company): RedirectResponse
    {
        if ($company->is_active && $request->user()?->company_id === $company->id) {
            return back()->with('error', 'No puedes suspender tu propia empresa activa.');
        }

        $company->update(['is_active' => ! $company->is_active]);

        return back()->with('success', $company->is_active ? 'Empresa reactivada.' : 'Empresa suspendida.');
    }
}

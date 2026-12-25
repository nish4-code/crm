<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Inertia\Inertia;
use Inertia\Response;

class TeamController extends Controller
{
    public function index(Request $request): Response
    {
        $companyId = (string) $request->user()->company_id;

        $users = User::query()
            ->with('branch:id,name')
            ->where('company_id', $companyId)
            ->orderBy('name')
            ->get()
            ->map(fn (User $u): array => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'role' => $u->role,
                'is_active' => $u->is_active,
                'branch_id' => $u->branch_id,
                'branch_name' => $u->branch?->name ?? 'Principal',
            ]);

        $branches = Branch::query()
            ->withCount('users')
            ->orderBy('name')
            ->get()
            ->map(fn (Branch $s): array => [
                'id' => $s->id,
                'name' => $s->name,
                'code' => $s->code,
                'address' => $s->address,
                'is_active' => $s->is_active,
                'users_count' => $s->users_count,
            ]);

        return Inertia::render('Settings/Team', [
            'users' => $users,
            'branches' => $branches,
            'currentUserId' => (string) $request->user()->id,
        ]);
    }

    public function storeUser(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'role' => ['required', 'in:admin,supervisor,operator,collector,accountant'],
            'branch_id' => ['nullable', 'uuid'],
        ]);

        $branchId = null;
        if (! empty($validated['branch_id'])) {
            $branchId = Branch::query()->findOrFail((string) $validated['branch_id'])->id;
        }

        User::query()->create([
            'company_id' => (string) $request->user()->company_id,
            'branch_id' => $branchId,
            'name' => $validated['name'],
            'email' => strtolower(trim($validated['email'])),
            'password' => Hash::make($validated['password']),
            'role' => $validated['role'],
            'is_active' => true,
        ]);

        return back()->with('success', 'Miembro del equipo creado correctamente.');
    }

    public function updateRole(Request $request, User $user): RedirectResponse
    {
        if ((string) $user->company_id !== (string) $request->user()->company_id) {
            abort(404);
        }

        $validated = $request->validate([
            'role' => ['required', 'in:admin,supervisor,operator,collector,accountant'],
        ]);

        $user->update(['role' => $validated['role']]);

        return back()->with('success', 'Rol actualizado correctamente.');
    }

    public function toggleUser(Request $request, User $user): RedirectResponse
    {
        if ((string) $user->company_id !== (string) $request->user()->company_id) {
            abort(404);
        }

        if ((string) $user->id === (string) $request->user()->id) {
            return back()->with('error', 'No puedes desactivar tu propio usuario.');
        }

        $user->update(['is_active' => ! $user->is_active]);

        return back()->with('success', $user->is_active ? 'Usuario activado.' : 'Usuario desactivado.');
    }

    public function storeBranch(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'code' => ['required', 'string', 'max:30'],
            'address' => ['nullable', 'string', 'max:220'],
        ]);

        Branch::query()->create([
            'name' => $validated['name'],
            'code' => trim($validated['code']),
            'address' => $validated['address'] ?? null,
            'is_active' => true,
        ]);

        return back()->with('success', 'Sucursal registrada correctamente.');
    }
}

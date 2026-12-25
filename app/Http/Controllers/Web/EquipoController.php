<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Sucursal;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Inertia\Inertia;
use Inertia\Response;

class EquipoController extends Controller
{
    public function index(Request $request): Response
    {
        $empresaId = (string) $request->user()->empresa_id;

        $usuarios = User::query()
            ->with('sucursal:id,nombre')
            ->where('empresa_id', $empresaId)
            ->orderBy('name')
            ->get()
            ->map(fn (User $u): array => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'rol' => $u->rol,
                'activo' => $u->activo,
                'sucursal_id' => $u->sucursal_id,
                'sucursal_nombre' => $u->sucursal?->nombre ?? 'Principal',
            ]);

        $sucursales = Sucursal::query()
            ->withCount('usuarios')
            ->orderBy('nombre')
            ->get()
            ->map(fn (Sucursal $s): array => [
                'id' => $s->id,
                'nombre' => $s->nombre,
                'codigo' => $s->codigo,
                'direccion' => $s->direccion,
                'activo' => $s->activo,
                'usuarios_count' => $s->usuarios_count,
            ]);

        return Inertia::render('Configuracion/Equipo', [
            'usuarios' => $usuarios,
            'sucursales' => $sucursales,
            'currentUserId' => (string) $request->user()->id,
        ]);
    }

    public function storeUsuario(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'rol' => ['required', 'in:admin,supervisor,operador,cobrador,contador'],
            'sucursal_id' => ['nullable', 'uuid'],
        ]);

        $sucursalId = null;
        if (! empty($validated['sucursal_id'])) {
            $sucursalId = Sucursal::query()->findOrFail((string) $validated['sucursal_id'])->id;
        }

        User::query()->create([
            'empresa_id' => (string) $request->user()->empresa_id,
            'sucursal_id' => $sucursalId,
            'name' => $validated['name'],
            'email' => strtolower(trim($validated['email'])),
            'password' => Hash::make($validated['password']),
            'rol' => $validated['rol'],
            'activo' => true,
        ]);

        return back()->with('success', 'Miembro del equipo creado correctamente.');
    }

    public function updateRol(Request $request, User $usuario): RedirectResponse
    {
        if ((string) $usuario->empresa_id !== (string) $request->user()->empresa_id) {
            abort(404);
        }

        $validated = $request->validate([
            'rol' => ['required', 'in:admin,supervisor,operador,cobrador,contador'],
        ]);

        $usuario->update(['rol' => $validated['rol']]);

        return back()->with('success', 'Rol actualizado correctamente.');
    }

    public function toggleUsuario(Request $request, User $usuario): RedirectResponse
    {
        if ((string) $usuario->empresa_id !== (string) $request->user()->empresa_id) {
            abort(404);
        }

        if ((string) $usuario->id === (string) $request->user()->id) {
            return back()->with('error', 'No puedes desactivar tu propio usuario.');
        }

        $usuario->update(['activo' => ! $usuario->activo]);

        return back()->with('success', $usuario->activo ? 'Usuario activado.' : 'Usuario desactivado.');
    }

    public function storeSucursal(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'nombre' => ['required', 'string', 'max:120'],
            'codigo' => ['required', 'string', 'max:30'],
            'direccion' => ['nullable', 'string', 'max:220'],
        ]);

        Sucursal::query()->create([
            'nombre' => $validated['nombre'],
            'codigo' => trim($validated['codigo']),
            'direccion' => $validated['direccion'] ?? null,
            'activo' => true,
        ]);

        return back()->with('success', 'Sucursal registrada correctamente.');
    }
}

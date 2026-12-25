<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\CuentaReceptora;
use App\Models\Dispositivo;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class CuentaDispositivoController extends Controller
{
    public function index(Request $request): Response
    {
        $cuentas = CuentaReceptora::query()
            ->withCount('dispositivos')
            ->orderBy('nombre')
            ->get()
            ->map(fn (CuentaReceptora $cuenta): array => [
                'id' => $cuenta->id,
                'nombre' => $cuenta->nombre,
                'proveedor' => $cuenta->proveedor,
                'identificador' => $cuenta->identificador,
                'titular_alias_propio' => $cuenta->titular_alias_propio,
                'activo' => $cuenta->activo,
                'dispositivos_count' => $cuenta->dispositivos_count,
            ]);

        $dispositivos = Dispositivo::query()
            ->with('cuentaReceptora:id,nombre')
            ->orderBy('nombre')
            ->get()
            ->map(fn (Dispositivo $dispositivo): array => [
                'id' => $dispositivo->id,
                'cuenta_receptora_id' => $dispositivo->cuenta_receptora_id,
                'cuenta_nombre' => $dispositivo->cuentaReceptora?->nombre ?? 'Sin cuenta',
                'nombre' => $dispositivo->nombre,
                'api_key_prefix' => $dispositivo->api_key_prefix,
                'activo' => $dispositivo->activo,
                'ultimo_ping_at' => $dispositivo->ultimo_ping_at?->setTimezone('America/Lima')->toIso8601String(),
            ]);

        return Inertia::render('Configuracion/Cuentas', [
            'cuentas' => $cuentas,
            'dispositivos' => $dispositivos,
            'apiEndpoint' => $request->getSchemeAndHttpHost().'/api/v1/avisos',
        ]);
    }

    public function storeCuenta(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'nombre' => ['required', 'string', 'max:120'],
            'proveedor' => ['required', 'string', 'in:yape,plin,bcp,bbva,interbank,scotiabank,otro'],
            'identificador' => ['required', 'string', 'max:60'],
            'titular_alias_propio' => ['nullable', 'string', 'max:150'],
        ]);

        $cuenta = CuentaReceptora::query()->create([
            ...$validated,
            'activo' => true,
        ]);

        Cache::forget("empresa:{$cuenta->empresa_id}:own_aliases");

        return back()->with('success', 'Cuenta receptora registrada.');
    }

    public function updateCuenta(Request $request, CuentaReceptora $cuenta): RedirectResponse
    {
        $validated = $request->validate([
            'nombre' => ['required', 'string', 'max:120'],
            'identificador' => ['required', 'string', 'max:60'],
            'titular_alias_propio' => ['nullable', 'string', 'max:150'],
            'activo' => ['sometimes', 'boolean'],
        ]);

        $cuenta->update($validated);
        Cache::forget("empresa:{$cuenta->empresa_id}:own_aliases");

        return back()->with('success', 'Cuenta receptora actualizada.');
    }

    public function storeDispositivo(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'cuenta_receptora_id' => ['required', 'integer'],
            'nombre' => ['required', 'string', 'max:120'],
        ]);

        $cuenta = CuentaReceptora::query()->findOrFail((int) $validated['cuenta_receptora_id']);
        $plainToken = 'dev_'.Str::random(40);

        Dispositivo::query()->create([
            'empresa_id' => $cuenta->empresa_id,
            'cuenta_receptora_id' => $cuenta->id,
            'nombre' => $validated['nombre'],
            'api_key_hash' => hash('sha256', $plainToken),
            'api_key_prefix' => substr($plainToken, 0, 12),
            'activo' => true,
        ]);

        return back()
            ->with('success', 'Dispositivo registrado. Guarda el token ahora porque solo se muestra una vez.')
            ->with('generated_token', $plainToken)
            ->with('generated_device_name', $validated['nombre']);
    }

    public function toggleCuenta(CuentaReceptora $cuenta): RedirectResponse
    {
        $cuenta->update(['activo' => ! $cuenta->activo]);
        Cache::forget("empresa:{$cuenta->empresa_id}:own_aliases");

        return back()->with('success', $cuenta->activo ? 'Cuenta activada.' : 'Cuenta desactivada.');
    }

    public function rotarToken(Dispositivo $dispositivo): RedirectResponse
    {
        $plainToken = 'dev_'.Str::random(40);
        $dispositivo->update([
            'api_key_hash' => hash('sha256', $plainToken),
            'api_key_prefix' => substr($plainToken, 0, 12),
        ]);

        return back()
            ->with('success', 'Token rotado. El token anterior quedó revocado inmediatamente.')
            ->with('generated_token', $plainToken)
            ->with('generated_device_name', $dispositivo->nombre);
    }

    public function toggleDispositivo(Dispositivo $dispositivo): RedirectResponse
    {
        $dispositivo->update([
            'activo' => ! $dispositivo->activo,
        ]);

        return back()->with('success', $dispositivo->activo ? 'Dispositivo activado.' : 'Dispositivo desactivado.');
    }
}

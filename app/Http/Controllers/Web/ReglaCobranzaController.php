<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\ReglaCobranza;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;

class ReglaCobranzaController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'nombre' => ['required', 'string', 'max:120'],
            'dias_relativos' => ['required', 'integer', 'min:-30', 'max:180'],
            'accion' => ['required', 'in:notificar_whatsapp,notificar_email,suspender_suscripcion'],
            'canal' => ['required', 'in:whatsapp,email,sms'],
            'mensaje_plantilla' => ['nullable', 'string', 'max:1000'],
        ]);

        ReglaCobranza::query()->create([
            'empresa_id' => (string) $request->user()->empresa_id,
            'nombre' => $validated['nombre'],
            'dias_relativos' => (int) $validated['dias_relativos'],
            'accion' => $validated['accion'],
            'canal' => $validated['canal'],
            'mensaje_plantilla' => ($validated['mensaje_plantilla'] ?? null) ?: null,
            'activo' => true,
        ]);

        return back()->with('success', 'Regla de cobranza creada correctamente.');
    }

    public function toggle(ReglaCobranza $regla): RedirectResponse
    {
        $regla->update(['activo' => ! $regla->activo]);

        return back()->with('success', $regla->activo ? 'Regla activada.' : 'Regla pausada.');
    }

    public function destroy(ReglaCobranza $regla): RedirectResponse
    {
        $regla->delete();

        return back()->with('success', 'Regla de cobranza eliminada.');
    }

    public function ejecutarAhora(): RedirectResponse
    {
        Artisan::call('crm:procesar-cobranza');

        return back()->with('success', 'Barrido de reglas de cobranza ejecutado correctamente.');
    }
}

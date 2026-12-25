<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\CollectionRule;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;

class CollectionRuleController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'relative_days' => ['required', 'integer', 'min:-30', 'max:180'],
            'action' => ['required', 'in:notify_whatsapp,notify_email,suspend_subscription'],
            'channel' => ['required', 'in:whatsapp,email,sms'],
            'message_template' => ['nullable', 'string', 'max:1000'],
        ]);

        CollectionRule::query()->create([
            'company_id' => (string) $request->user()->company_id,
            'name' => $validated['name'],
            'relative_days' => (int) $validated['relative_days'],
            'action' => $validated['action'],
            'channel' => $validated['channel'],
            'message_template' => ($validated['message_template'] ?? null) ?: null,
            'is_active' => true,
        ]);

        return back()->with('success', 'Regla de cobranza creada correctamente.');
    }

    public function toggle(CollectionRule $rule): RedirectResponse
    {
        $rule->update(['is_active' => ! $rule->is_active]);

        return back()->with('success', $rule->is_active ? 'Regla activada.' : 'Regla pausada.');
    }

    public function destroy(CollectionRule $rule): RedirectResponse
    {
        $rule->delete();

        return back()->with('success', 'Regla de cobranza eliminada.');
    }

    public function runNow(): RedirectResponse
    {
        Artisan::call('kobra:process-collections');

        return back()->with('success', 'Barrido de reglas de cobranza ejecutado correctamente.');
    }
}

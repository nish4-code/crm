<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Company;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class BrandPortalController extends Controller
{
    public function index(Request $request): Response
    {
        $company = Company::query()->findOrFail($request->user()->company_id);

        return Inertia::render('Settings/Brand', [
            'brand' => [
                'name' => $company->name,
                'tax_id' => $company->tax_id ?? '',
                'logo_url' => $company->logo_path ? Storage::disk('public')->url($company->logo_path) : null,
                'portal_color' => $company->portal_color ?: '#0f172a',
                'panel_theme' => $company->panel_theme ?: 'cobalt',
                'portal_message' => $company->portal_message ?? '',
                'support_whatsapp' => $company->support_whatsapp ?? '',
            ],
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $company = Company::query()->findOrFail($request->user()->company_id);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'tax_id' => ['nullable', 'string', 'max:20'],
            'portal_color' => ['required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'panel_theme' => ['nullable', 'string', 'in:cobalt,indigo,teal,emerald,amber,rose,slate'],
            'portal_message' => ['nullable', 'string', 'max:300'],
            'support_whatsapp' => ['nullable', 'string', 'max:30'],
            'logo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ]);

        $logoPath = $company->logo_path;
        if ($request->hasFile('logo')) {
            if ($logoPath) {
                Storage::disk('public')->delete($logoPath);
            }
            $logoPath = $request->file('logo')->store('logos', 'public');
        }

        $company->update([
            'name' => trim($validated['name']),
            'tax_id' => ($validated['tax_id'] ?? null) ? trim($validated['tax_id']) : null,
            'portal_color' => strtolower($validated['portal_color']),
            'panel_theme' => $validated['panel_theme'] ?? $company->panel_theme ?? 'cobalt',
            'portal_message' => ($validated['portal_message'] ?? null) ? trim($validated['portal_message']) : null,
            'support_whatsapp' => ($validated['support_whatsapp'] ?? null) ? trim($validated['support_whatsapp']) : null,
            'logo_path' => $logoPath,
        ]);

        return back()->with('success', 'Identidad visual y configuración del portal actualizadas.');
    }

    public function removeLogo(Request $request): RedirectResponse
    {
        $company = Company::query()->findOrFail($request->user()->company_id);

        if ($company->logo_path) {
            Storage::disk('public')->delete($company->logo_path);
            $company->update(['logo_path' => null]);
        }

        return back()->with('success', 'Logotipo eliminado.');
    }

    public function updateTheme(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'panel_theme' => ['required', 'string', 'in:cobalt,indigo,teal,emerald,amber,rose,slate'],
        ]);

        $company = Company::query()->findOrFail($request->user()->company_id);
        $company->update([
            'panel_theme' => $validated['panel_theme'],
        ]);

        return back()->with('success', 'Color del panel actualizado.');
    }
}

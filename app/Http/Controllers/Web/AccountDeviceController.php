<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Models\ReceivingAccount;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class AccountDeviceController extends Controller
{
    public function index(Request $request): Response
    {
        $accounts = ReceivingAccount::query()
            ->withCount('devices')
            ->orderBy('name')
            ->get()
            ->map(fn (ReceivingAccount $account): array => [
                'id' => $account->id,
                'name' => $account->name,
                'provider' => $account->provider,
                'identifier' => $account->identifier,
                'owner_alias' => $account->owner_alias,
                'qr_url' => $account->qr_path ? Storage::disk('public')->url($account->qr_path) : null,
                'is_active' => $account->is_active,
                'devices_count' => $account->devices_count,
            ]);

        $devices = Device::query()
            ->with('receivingAccount:id,name')
            ->orderBy('name')
            ->get()
            ->map(fn (Device $device): array => [
                'id' => $device->id,
                'receiving_account_id' => $device->receiving_account_id,
                'account_name' => $device->receivingAccount?->name ?? 'Sin cuenta',
                'name' => $device->name,
                'api_key_prefix' => $device->api_key_prefix,
                'is_active' => $device->is_active,
                'last_ping_at' => $device->last_ping_at?->setTimezone('America/Lima')->toIso8601String(),
            ]);

        return Inertia::render('Settings/Accounts', [
            'accounts' => $accounts,
            'devices' => $devices,
            'apiEndpoint' => $request->getSchemeAndHttpHost().'/api/v1/notifications',
        ]);
    }

    public function storeAccount(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'provider' => ['required', 'string', 'in:yape,plin,bcp,bbva,interbank,scotiabank,other'],
            'identifier' => ['required', 'string', 'max:60'],
            'owner_alias' => ['nullable', 'string', 'max:150'],
        ]);

        $account = ReceivingAccount::query()->create([
            ...$validated,
            'is_active' => true,
        ]);

        Cache::forget("company:{$account->company_id}:own_aliases");

        return back()->with('success', 'Cuenta receptora registrada.');
    }

    public function updateAccount(Request $request, ReceivingAccount $account): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'identifier' => ['required', 'string', 'max:60'],
            'owner_alias' => ['nullable', 'string', 'max:150'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $account->update($validated);
        Cache::forget("company:{$account->company_id}:own_aliases");

        return back()->with('success', 'Cuenta receptora actualizada.');
    }

    public function storeDevice(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'receiving_account_id' => ['required', 'uuid'],
            'name' => ['required', 'string', 'max:120'],
        ]);

        $account = ReceivingAccount::query()->findOrFail((string) $validated['receiving_account_id']);
        $plainToken = 'dev_'.Str::random(40);

        Device::query()->create([
            'company_id' => $account->company_id,
            'receiving_account_id' => $account->id,
            'name' => $validated['name'],
            'api_key_hash' => hash('sha256', $plainToken),
            'api_key_prefix' => substr($plainToken, 0, 12),
            'is_active' => true,
        ]);

        return back()
            ->with('success', 'Dispositivo registrado. Guarda el token ahora porque solo se muestra una vez.')
            ->with('generated_token', $plainToken)
            ->with('generated_device_name', $validated['name']);
    }

    public function toggleAccount(ReceivingAccount $account): RedirectResponse
    {
        $account->update(['is_active' => ! $account->is_active]);
        Cache::forget("company:{$account->company_id}:own_aliases");

        return back()->with('success', $account->is_active ? 'Cuenta activada.' : 'Cuenta desactivada.');
    }

    public function uploadQr(Request $request, ReceivingAccount $account): RedirectResponse
    {
        $request->validate([
            'qr' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ]);

        if ($account->qr_path) {
            Storage::disk('public')->delete($account->qr_path);
        }

        $path = $request->file('qr')->store('qrs', 'public');
        $account->update(['qr_path' => $path]);

        return back()->with('success', 'Código QR guardado para esta cuenta.');
    }

    public function removeQr(ReceivingAccount $account): RedirectResponse
    {
        if ($account->qr_path) {
            Storage::disk('public')->delete($account->qr_path);
            $account->update(['qr_path' => null]);
        }

        return back()->with('success', 'Código QR eliminado.');
    }

    public function rotateToken(Device $device): RedirectResponse
    {
        $plainToken = 'dev_'.Str::random(40);
        $device->update([
            'api_key_hash' => hash('sha256', $plainToken),
            'api_key_prefix' => substr($plainToken, 0, 12),
        ]);

        return back()
            ->with('success', 'Token rotado. El token anterior quedó revocado inmediatamente.')
            ->with('generated_token', $plainToken)
            ->with('generated_device_name', $device->name);
    }

    public function toggleDevice(Device $device): RedirectResponse
    {
        $device->update([
            'is_active' => ! $device->is_active,
        ]);

        return back()->with('success', $device->is_active ? 'Dispositivo activado.' : 'Dispositivo desactivado.');
    }
}

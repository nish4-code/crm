<?php

namespace App\Http\Controllers\Web;

use App\Enums\DebtStatus;
use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Debt;
use App\Models\PortalVoucher;
use App\Models\ReceivingAccount;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class ClientPortalController extends Controller
{
    public function entry(): Response
    {
        return Inertia::render('Portal/Access', [
            'mode' => 'lookup',
            'token' => null,
            'passcodeType' => null,
            'clientHint' => null,
            'company' => [
                'name' => 'Portal de clientes',
                'logo_url' => null,
                'portal_color' => '#2563eb',
                'support_whatsapp' => null,
            ],
        ]);
    }

    public function lookupByDocument(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'document_number' => ['required', 'string', 'max:20'],
        ], [
            'document_number.required' => 'Ingresa tu número de DNI o documento.',
        ]);

        $normalized = trim($validated['document_number']);

        $client = Client::withoutGlobalScope('company')
            ->where('is_active', true)
            ->where('document_number', $normalized)
            ->first();

        if (! $client) {
            return back()->withErrors([
                'document_number' => 'No encontramos una cuenta activa con ese DNI.',
            ]);
        }

        if (! $client->hasPortalPasscode()) {
            $request->session()->put($this->sessionKey($client), true);
        }

        return redirect()->route('portal.show', ['token' => $client->portal_token]);
    }

    public function show(Request $request, string $token): Response
    {
        $client = Client::withoutGlobalScope('company')
            ->with(['company:id,name,tax_id,logo_path,portal_color,portal_message,support_whatsapp'])
            ->where('portal_token', $token)
            ->where('is_active', true)
            ->firstOrFail();

        $companyPayload = [
            'name' => $client->company?->name ?? 'Empresa',
            'tax_id' => $client->company?->tax_id,
            'logo_url' => $client->company?->logo_path
                ? Storage::disk('public')->url($client->company->logo_path)
                : null,
            'portal_color' => $client->company?->portal_color ?: '#2563eb',
            'portal_message' => $client->company?->portal_message,
            'support_whatsapp' => $client->company?->support_whatsapp,
        ];

        $isAuthenticated = (bool) $request->session()->get($this->sessionKey($client), false);

        if ($client->hasPortalPasscode() && ! $isAuthenticated) {
            return Inertia::render('Portal/Access', [
                'mode' => 'passcode',
                'token' => $token,
                'passcodeType' => $client->portal_passcode_type ?: 'pin',
                'clientHint' => $this->maskName($client->full_name),
                'company' => $companyPayload,
            ]);
        }

        if (! $client->hasPortalPasscode() && ! empty($client->document_number) && ! $isAuthenticated) {
            return Inertia::render('Portal/Access', [
                'mode' => 'dni_first_entry',
                'token' => $token,
                'passcodeType' => null,
                'clientHint' => $this->maskName($client->full_name),
                'company' => $companyPayload,
            ]);
        }

        $today = CarbonImmutable::now('America/Lima')->format('Y-m-d');

        $debts = Debt::withoutGlobalScope('company')
            ->where('company_id', $client->company_id)
            ->where('client_id', $client->id)
            ->orderByDesc('due_date')
            ->limit(50)
            ->get()
            ->map(fn (Debt $debt): array => [
                'id' => $debt->id,
                'concept' => $debt->concept,
                'amount_cents' => $debt->amount_cents,
                'paid_amount_cents' => $debt->paid_amount_cents,
                'pending_balance_cents' => $debt->pending_balance_cents,
                'due_date' => $debt->due_date->format('Y-m-d'),
                'is_overdue' => in_array($debt->status, [DebtStatus::Pending, DebtStatus::PartiallyPaid, DebtStatus::UnderReview], true)
                    && $debt->due_date->format('Y-m-d') < $today,
                'status' => $debt->status->value,
                'paid_at' => $debt->paid_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        $pendingCents = (int) $debts
            ->whereIn('status', [DebtStatus::Pending->value, DebtStatus::PartiallyPaid->value, DebtStatus::UnderReview->value])
            ->sum('pending_balance_cents');

        $overdueCents = (int) $debts
            ->where('is_overdue', true)
            ->sum('pending_balance_cents');

        $paidCents = (int) $debts
            ->where('status', DebtStatus::Paid->value)
            ->sum('amount_cents');

        $paymentAccounts = ReceivingAccount::withoutGlobalScope('company')
            ->where('company_id', $client->company_id)
            ->where('is_active', true)
            ->orderBy('provider')
            ->get(['id', 'name', 'provider', 'identifier', 'owner_alias', 'qr_path'])
            ->map(fn (ReceivingAccount $c): array => [
                'id' => $c->id,
                'name' => $c->name,
                'provider' => $c->provider,
                'identifier' => $c->identifier,
                'owner' => $c->owner_alias,
                'qr_url' => $c->qr_path ? Storage::disk('public')->url($c->qr_path) : null,
            ]);

        $vouchers = PortalVoucher::withoutGlobalScope('company')
            ->with('debt:id,concept')
            ->where('company_id', $client->company_id)
            ->where('client_id', $client->id)
            ->orderByDesc('created_at')
            ->limit(15)
            ->get()
            ->map(fn (PortalVoucher $v): array => [
                'id' => $v->id,
                'debt_concept' => $v->debt?->concept ?? 'Abono general',
                'channel' => $v->channel,
                'operation_number' => $v->operation_number,
                'amount_cents' => $v->amount_cents,
                'status' => $v->status,
                'rejection_reason' => $v->rejection_reason,
                'created_at' => $v->created_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        return Inertia::render('Portal/Show', [
            'token' => $token,
            'company' => $companyPayload,
            'client' => [
                'full_name' => $client->full_name,
                'document_number' => $client->document_number,
                'credit_balance_cents' => $client->credit_balance_cents,
                'has_portal_passcode' => $client->hasPortalPasscode(),
                'portal_passcode_type' => $client->portal_passcode_type,
            ],
            'needsPasscodeSetup' => ! $client->hasPortalPasscode(),
            'pendingCents' => $pendingCents,
            'overdueCents' => $overdueCents,
            'paidCents' => $paidCents,
            'debts' => $debts->values(),
            'paymentAccounts' => $paymentAccounts->values(),
            'vouchers' => $vouchers->values(),
        ]);
    }

    public function authenticate(Request $request, string $token): RedirectResponse
    {
        $client = Client::withoutGlobalScope('company')
            ->where('portal_token', $token)
            ->where('is_active', true)
            ->firstOrFail();

        if ($client->hasPortalPasscode()) {
            $validated = $request->validate([
                'passcode' => ['required', 'string', 'max:64'],
            ], [
                'passcode.required' => $client->portal_passcode_type === 'pin'
                    ? 'Ingresa tu PIN de acceso.'
                    : 'Ingresa tu contraseña de acceso.',
            ]);

            if (! Hash::check($validated['passcode'], (string) $client->portal_passcode_hash)) {
                return back()->withErrors([
                    'passcode' => $client->portal_passcode_type === 'pin'
                        ? 'El PIN ingresado es incorrecto.'
                        : 'La contraseña ingresada es incorrecta.',
                ]);
            }

            $request->session()->put($this->sessionKey($client), true);

            return redirect()->route('portal.show', ['token' => $token]);
        }

        $validated = $request->validate([
            'document_number' => ['required', 'string', 'max:20'],
        ], [
            'document_number.required' => 'Ingresa tu número de DNI para continuar.',
        ]);

        if (strcasecmp(trim($validated['document_number']), trim((string) $client->document_number)) !== 0) {
            return back()->withErrors([
                'document_number' => 'El DNI ingresado no coincide con el titular de esta cuenta.',
            ]);
        }

        $request->session()->put($this->sessionKey($client), true);

        return redirect()->route('portal.show', ['token' => $token]);
    }

    public function savePasscode(Request $request, string $token): RedirectResponse
    {
        $client = Client::withoutGlobalScope('company')
            ->where('portal_token', $token)
            ->where('is_active', true)
            ->firstOrFail();

        $isAuthenticated = (bool) $request->session()->get($this->sessionKey($client), false);
        if (! $isAuthenticated && ($client->hasPortalPasscode() || ! empty($client->document_number))) {
            return redirect()->route('portal.show', ['token' => $token]);
        }

        $rules = [
            'passcode_type' => ['required', 'in:pin,password'],
            'passcode_confirmation' => ['required', 'same:passcode'],
        ];

        $messages = [
            'passcode.required' => 'Ingresa tu nueva clave de acceso.',
            'passcode.regex' => 'El PIN debe tener entre 4 y 6 dígitos numéricos.',
            'passcode.min' => 'La contraseña debe tener al menos 6 caracteres.',
            'passcode_confirmation.required' => 'Confirma tu clave de acceso.',
            'passcode_confirmation.same' => 'Las claves no coinciden.',
            'current_passcode.required' => 'Ingresa tu clave actual para cambiarla.',
        ];

        if ($request->input('passcode_type') === 'pin') {
            $rules['passcode'] = ['required', 'regex:/^\d{4,6}$/'];
        } else {
            $rules['passcode'] = ['required', 'string', 'min:6', 'max:64'];
        }

        if ($client->hasPortalPasscode()) {
            $rules['current_passcode'] = ['required', 'string', 'max:64'];
        }

        $validated = $request->validate($rules, $messages);

        if ($client->hasPortalPasscode() && ! Hash::check($validated['current_passcode'], (string) $client->portal_passcode_hash)) {
            return back()->withErrors([
                'current_passcode' => 'La clave actual es incorrecta.',
            ]);
        }

        $client->update([
            'portal_passcode_hash' => Hash::make($validated['passcode']),
            'portal_passcode_type' => $validated['passcode_type'],
        ]);

        $request->session()->put($this->sessionKey($client), true);

        return back()->with(
            'success',
            $validated['passcode_type'] === 'pin'
                ? 'Tu PIN de acceso se guardó correctamente. Úsalo en tu próximo ingreso.'
                : 'Tu contraseña de acceso se guardó correctamente. Úsala en tu próximo ingreso.'
        );
    }

    public function logout(Request $request, string $token): RedirectResponse
    {
        $client = Client::withoutGlobalScope('company')
            ->where('portal_token', $token)
            ->where('is_active', true)
            ->firstOrFail();

        $request->session()->forget($this->sessionKey($client));

        return redirect()->route('portal.show', ['token' => $token]);
    }

    public function storeVoucher(Request $request, string $token): RedirectResponse
    {
        $client = Client::withoutGlobalScope('company')
            ->where('portal_token', $token)
            ->where('is_active', true)
            ->firstOrFail();

        if ($client->hasPortalPasscode() && ! $request->session()->get($this->sessionKey($client), false)) {
            return redirect()
                ->route('portal.show', ['token' => $token])
                ->withErrors(['passcode' => 'Inicia sesión en tu portal antes de enviar un comprobante.']);
        }

        $validated = $request->validate([
            'debt_id' => ['nullable', 'uuid'],
            'channel' => ['required', 'in:yape,plin,bcp,bbva,interbank,scotiabank,other'],
            'operation_number' => ['required', 'string', 'max:60'],
            'amount_soles' => ['required', 'string'],
            'notes' => ['nullable', 'string', 'max:300'],
            'file' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:4096'],
        ]);

        $amountCents = MoneyParser::solesToCents($validated['amount_soles']);
        if ($amountCents <= 0) {
            return back()->withErrors(['amount_soles' => 'El monto debe ser mayor a cero.']);
        }

        $operationNumber = trim($validated['operation_number']);

        $duplicateOperationExists = PortalVoucher::withoutGlobalScope('company')
            ->where('company_id', $client->company_id)
            ->where('channel', $validated['channel'])
            ->whereRaw('LOWER(operation_number) = ?', [mb_strtolower($operationNumber)])
            ->whereIn('status', ['pending', 'approved'])
            ->exists();

        if ($duplicateOperationExists) {
            return back()->withErrors([
                'operation_number' => 'Este número de operación ya fue registrado anteriormente.',
            ]);
        }

        $debtId = ($validated['debt_id'] ?? null) ?: null;
        if ($debtId !== null) {
            $selectedDebt = Debt::withoutGlobalScope('company')
                ->where('company_id', $client->company_id)
                ->where('client_id', $client->id)
                ->find($debtId);

            if ($selectedDebt !== null && in_array($selectedDebt->status, [DebtStatus::Paid, DebtStatus::Cancelled], true)) {
                return back()->withErrors([
                    'debt_id' => 'La cuota seleccionada ya figura como pagada o anulada.',
                ]);
            }
        }

        $filePath = null;
        if ($request->hasFile('file')) {
            $filePath = $request->file('file')->store('vouchers', 'public');
        }

        PortalVoucher::withoutGlobalScope('company')->create([
            'company_id' => $client->company_id,
            'client_id' => $client->id,
            'debt_id' => $debtId,
            'channel' => $validated['channel'],
            'operation_number' => $operationNumber,
            'amount_cents' => $amountCents,
            'file_path' => $filePath,
            'status' => 'pending',
            'notes' => ($validated['notes'] ?? null) ?: null,
        ]);

        return back()->with('success', 'Comprobante enviado correctamente. Nuestro equipo lo verificará en breve.');
    }

    private function sessionKey(Client $client): string
    {
        return "portal_auth.{$client->id}";
    }

    private function maskName(string $fullName): string
    {
        $parts = preg_split('/\s+/', trim($fullName)) ?: [];
        if (count($parts) <= 1) {
            return $fullName;
        }

        $first = $parts[0];
        $secondInitial = mb_substr($parts[1], 0, 1).'.';

        return "{$first} {$secondInitial}";
    }
}

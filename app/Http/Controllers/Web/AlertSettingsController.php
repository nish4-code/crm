<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\AlertSetting;
use App\Models\AuditEvent;
use App\Models\User;
use App\Services\Notifications\PaymentAlertService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AlertSettingsController extends Controller
{
    public function __construct(
        private readonly PaymentAlertService $alertService,
    ) {}

    public function index(Request $request): Response
    {
        $companyId = (string) $request->user()->company_id;

        $config = AlertSetting::query()->firstOrCreate(
            ['company_id' => $companyId],
            [
                'email_enabled' => false,
                'sender_name' => 'Kobra Alertas',
                'sender_email' => config('mail.from.address'),
                'recipient_user_ids' => [$request->user()->id],
                'extra_emails' => [],
                'telegram_enabled' => false,
                'events' => ['payment.auto_reconciled', 'payment.in_review', 'payment.manual'],
            ]
        );

        $users = User::query()
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'email', 'role']);

        $history = AuditEvent::query()
            ->where('event', 'alert.sent')
            ->orderByDesc('id')
            ->limit(15)
            ->get()
            ->map(fn (AuditEvent $ev): array => [
                'id' => $ev->id,
                'subject' => (string) ($ev->metadata['subject'] ?? 'Alerta de pago'),
                'source_event' => (string) ($ev->metadata['source_event'] ?? '-'),
                'channels' => $ev->metadata['channels'] ?? [],
                'created_at' => $ev->created_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
            ]);

        return Inertia::render('Settings/Alerts', [
            'config' => [
                'email_enabled' => $config->email_enabled,
                'sender_name' => $config->sender_name ?? 'Kobra Alertas',
                'sender_email' => $config->sender_email ?? '',
                'recipient_user_ids' => array_map('strval', $config->recipient_user_ids ?? []),
                'extra_emails' => implode(', ', $config->extra_emails ?? []),
                'telegram_enabled' => $config->telegram_enabled,
                'telegram_bot_token' => $config->telegram_bot_token ?? '',
                'telegram_chat_id' => $config->telegram_chat_id ?? '',
                'events' => $config->events ?? [],
            ],
            'users' => $users,
            'history' => $history,
            'mailDriver' => config('mail.default'),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'email_enabled' => ['required', 'boolean'],
            'sender_name' => ['nullable', 'string', 'max:120'],
            'sender_email' => ['nullable', 'email', 'max:150'],
            'recipient_user_ids' => ['nullable', 'array'],
            'recipient_user_ids.*' => ['uuid'],
            'extra_emails' => ['nullable', 'string', 'max:1000'],
            'telegram_enabled' => ['required', 'boolean'],
            'telegram_bot_token' => ['nullable', 'string', 'max:180'],
            'telegram_chat_id' => ['nullable', 'string', 'max:80'],
            'events' => ['nullable', 'array'],
            'events.*' => ['string', 'in:payment.auto_reconciled,payment.in_review,payment.manual'],
        ]);

        $extras = [];
        if (! empty($validated['extra_emails'])) {
            $parts = preg_split('/[,;\s]+/', $validated['extra_emails']) ?: [];
            foreach ($parts as $part) {
                $clean = strtolower(trim($part));
                if ($clean !== '' && filter_var($clean, FILTER_VALIDATE_EMAIL)) {
                    $extras[] = $clean;
                }
            }
        }

        AlertSetting::query()->updateOrCreate(
            ['company_id' => (string) $request->user()->company_id],
            [
                'email_enabled' => (bool) $validated['email_enabled'],
                'sender_name' => ($validated['sender_name'] ?? null) ?: null,
                'sender_email' => ($validated['sender_email'] ?? null) ?: null,
                'recipient_user_ids' => array_values(array_unique(array_map('strval', $validated['recipient_user_ids'] ?? []))),
                'extra_emails' => array_values(array_unique($extras)),
                'telegram_enabled' => (bool) $validated['telegram_enabled'],
                'telegram_bot_token' => ! empty($validated['telegram_bot_token']) ? trim($validated['telegram_bot_token']) : null,
                'telegram_chat_id' => ! empty($validated['telegram_chat_id']) ? trim($validated['telegram_chat_id']) : null,
                'events' => array_values(array_unique($validated['events'] ?? [])),
            ]
        );

        return back()->with('success', 'Configuración de alertas guardada correctamente.');
    }

    public function testEmail(Request $request): RedirectResponse
    {
        $config = AlertSetting::query()
            ->where('company_id', (string) $request->user()->company_id)
            ->firstOrFail();

        $result = $this->alertService->sendTestEmail($config, (string) $request->user()->email);

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function testTelegram(Request $request): RedirectResponse
    {
        $config = AlertSetting::query()
            ->where('company_id', (string) $request->user()->company_id)
            ->firstOrFail();

        if (! $config->telegram_bot_token || ! $config->telegram_chat_id) {
            return back()->with('error', 'Completa y guarda el Bot Token y el Chat ID de Telegram primero.');
        }

        $result = $this->alertService->sendTelegramMessage(
            $config->telegram_bot_token,
            $config->telegram_chat_id,
            "Kobra · Mensaje de prueba\n\nLas alertas de pagos registrados llegarán a este chat."
        );

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }
}

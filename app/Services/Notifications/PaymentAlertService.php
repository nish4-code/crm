<?php

namespace App\Services\Notifications;

use App\Models\AlertSetting;
use App\Models\AuditEvent;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Throwable;

final class PaymentAlertService
{
    public function notifyPaymentEvent(string $companyId, string $event, array $data): void
    {
        $config = AlertSetting::withoutGlobalScope('company')
            ->where('company_id', $companyId)
            ->first();

        if ($config === null) {
            return;
        }

        $activeEvents = $config->events ?? [];
        if (! in_array($event, $activeEvents, true)) {
            return;
        }

        $subject = $this->buildSubject($event, $data);
        $body = $this->buildBody($event, $data);

        $sentChannels = [];

        if ($config->email_enabled) {
            $recipients = $this->resolveEmailRecipients($config);
            if ($recipients !== []) {
                try {
                    Mail::raw($body, function ($message) use ($recipients, $subject, $config): void {
                        $message->to($recipients)->subject($subject);
                        if ($config->sender_email) {
                            $message->from(
                                $config->sender_email,
                                $config->sender_name ?: 'Kobra'
                            );
                        }
                    });
                    $sentChannels[] = 'email';
                } catch (Throwable) {
                }
            }
        }

        if ($config->telegram_enabled && $config->telegram_bot_token && $config->telegram_chat_id) {
            if ($this->sendTelegramMessage($config->telegram_bot_token, $config->telegram_chat_id, $subject."\n\n".$body)['ok']) {
                $sentChannels[] = 'telegram';
            }
        }

        if ($sentChannels !== []) {
            AuditEvent::withoutGlobalScope('company')->create([
                'company_id' => $companyId,
                'user_id' => null,
                'event' => 'alert.sent',
                'metadata' => [
                    'source_event' => $event,
                    'channels' => $sentChannels,
                    'subject' => $subject,
                ],
                'created_at' => now(),
            ]);
        }
    }

    public function resolveEmailRecipients(AlertSetting $config): array
    {
        $emails = [];

        $userIds = array_values(array_filter(array_map('strval', $config->recipient_user_ids ?? [])));
        if ($userIds !== []) {
            $userEmails = User::query()
                ->where('company_id', $config->company_id)
                ->where('is_active', true)
                ->whereIn('id', $userIds)
                ->pluck('email')
                ->all();
            $emails = array_merge($emails, $userEmails);
        }

        foreach ($config->extra_emails ?? [] as $extra) {
            $clean = strtolower(trim((string) $extra));
            if ($clean !== '' && filter_var($clean, FILTER_VALIDATE_EMAIL)) {
                $emails[] = $clean;
            }
        }

        return array_values(array_unique($emails));
    }

    public function sendTestEmail(AlertSetting $config, string $fallbackEmail): array
    {
        $recipients = $this->resolveEmailRecipients($config);
        if ($recipients === []) {
            $recipients = [$fallbackEmail];
        }

        try {
            Mail::raw(
                "Esta es una alerta de prueba desde Kobra.\n\nLos avisos de pagos registrados se enviarán a estos destinatarios.",
                function ($message) use ($recipients, $config): void {
                    $message->to($recipients)->subject('Kobra · Prueba de alertas por correo');
                    if ($config->sender_email) {
                        $message->from(
                            $config->sender_email,
                            $config->sender_name ?: 'Kobra'
                        );
                    }
                }
            );

            return [
                'ok' => true,
                'message' => 'Correo de prueba enviado a '.count($recipients).' destinatario(s).',
            ];
        } catch (Throwable $exception) {
            return [
                'ok' => false,
                'message' => 'No se pudo enviar el correo: '.$exception->getMessage(),
            ];
        }
    }

    public function sendTelegramMessage(string $botToken, string $chatId, string $text): array
    {
        try {
            $response = Http::timeout(5)->post("https://api.telegram.org/bot{$botToken}/sendMessage", [
                'chat_id' => $chatId,
                'text' => $text,
            ]);

            if ($response->successful()) {
                return ['ok' => true, 'message' => 'Mensaje enviado a Telegram correctamente.'];
            }

            return [
                'ok' => false,
                'message' => 'Telegram respondió HTTP '.$response->status().'. Verifica el Bot Token y Chat ID.',
            ];
        } catch (Throwable $exception) {
            return [
                'ok' => false,
                'message' => 'Error de conexión con Telegram: '.$exception->getMessage(),
            ];
        }
    }

    private function buildSubject(string $event, array $data): string
    {
        $amount = (string) ($data['amount'] ?? 'S/ 0.00');

        return match ($event) {
            'payment.auto_reconciled' => "Kobra · Pago auto-conciliado por {$amount}",
            'payment.in_review' => "Kobra · Nuevo pago por revisar ({$amount})",
            'payment.manual' => "Kobra · Pago manual registrado ({$amount})",
            default => "Kobra · Movimiento de pago ({$amount})",
        };
    }

    private function buildBody(string $event, array $data): string
    {
        $lines = [
            'Notificación automática de Kobra',
            'Evento: '.$event,
            'Monto: '.($data['amount'] ?? '-'),
            'Pagador / Cliente: '.($data['payer'] ?? '-'),
            'Canal / Cuenta: '.($data['channel'] ?? '-'),
            'Concepto: '.($data['concept'] ?? '-'),
            'Fecha: '.now('America/Lima')->format('d/m/Y H:i'),
        ];

        return implode("\n", $lines);
    }
}

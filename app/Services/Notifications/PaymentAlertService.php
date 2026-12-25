<?php

namespace App\Services\Notifications;

use App\Models\AuditoriaEvento;
use App\Models\ConfiguracionAlerta;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Throwable;

final class PaymentAlertService
{
    public function notifyPaymentEvent(string $empresaId, string $evento, array $datos): void
    {
        $config = ConfiguracionAlerta::withoutGlobalScope('empresa')
            ->where('empresa_id', $empresaId)
            ->first();

        if ($config === null) {
            return;
        }

        $eventosActivos = $config->eventos ?? [];
        if (! in_array($evento, $eventosActivos, true)) {
            return;
        }

        $asunto = $this->buildSubject($evento, $datos);
        $cuerpo = $this->buildBody($evento, $datos);

        $canalesEnviados = [];

        if ($config->correo_habilitado) {
            $destinatarios = $this->resolveEmailRecipients($config);
            if ($destinatarios !== []) {
                try {
                    Mail::raw($cuerpo, function ($message) use ($destinatarios, $asunto, $config): void {
                        $message->to($destinatarios)->subject($asunto);
                        if ($config->correo_remitente_email) {
                            $message->from(
                                $config->correo_remitente_email,
                                $config->correo_remitente_nombre ?: 'Kobra'
                            );
                        }
                    });
                    $canalesEnviados[] = 'correo';
                } catch (Throwable) {
                }
            }
        }

        if ($config->telegram_habilitado && $config->telegram_bot_token && $config->telegram_chat_id) {
            if ($this->sendTelegramMessage($config->telegram_bot_token, $config->telegram_chat_id, $asunto."\n\n".$cuerpo)['ok']) {
                $canalesEnviados[] = 'telegram';
            }
        }

        if ($canalesEnviados !== []) {
            AuditoriaEvento::withoutGlobalScope('empresa')->create([
                'empresa_id' => $empresaId,
                'usuario_id' => null,
                'evento' => 'alerta.enviada',
                'metadata' => [
                    'evento_origen' => $evento,
                    'canales' => $canalesEnviados,
                    'asunto' => $asunto,
                ],
                'created_at' => now(),
            ]);
        }
    }

    public function resolveEmailRecipients(ConfiguracionAlerta $config): array
    {
        $emails = [];

        $userIds = array_values(array_filter(array_map('strval', $config->usuarios_destinatarios ?? [])));
        if ($userIds !== []) {
            $userEmails = User::query()
                ->where('empresa_id', $config->empresa_id)
                ->where('activo', true)
                ->whereIn('id', $userIds)
                ->pluck('email')
                ->all();
            $emails = array_merge($emails, $userEmails);
        }

        foreach ($config->correos_adicionales ?? [] as $extra) {
            $clean = strtolower(trim((string) $extra));
            if ($clean !== '' && filter_var($clean, FILTER_VALIDATE_EMAIL)) {
                $emails[] = $clean;
            }
        }

        return array_values(array_unique($emails));
    }

    public function sendTestEmail(ConfiguracionAlerta $config, string $fallbackEmail): array
    {
        $destinatarios = $this->resolveEmailRecipients($config);
        if ($destinatarios === []) {
            $destinatarios = [$fallbackEmail];
        }

        try {
            Mail::raw(
                "Esta es una alerta de prueba desde Kobra.\n\nLos avisos de pagos registrados se enviarán a estos destinatarios.",
                function ($message) use ($destinatarios, $config): void {
                    $message->to($destinatarios)->subject('Kobra · Prueba de alertas por correo');
                    if ($config->correo_remitente_email) {
                        $message->from(
                            $config->correo_remitente_email,
                            $config->correo_remitente_nombre ?: 'Kobra'
                        );
                    }
                }
            );

            return [
                'ok' => true,
                'message' => 'Correo de prueba enviado a '.count($destinatarios).' destinatario(s).',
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

    private function buildSubject(string $evento, array $datos): string
    {
        $monto = (string) ($datos['monto'] ?? 'S/ 0.00');

        return match ($evento) {
            'pago.auto_conciliado' => "Kobra · Pago auto-conciliado por {$monto}",
            'pago.en_revision' => "Kobra · Nuevo pago por revisar ({$monto})",
            'pago.manual' => "Kobra · Pago manual registrado ({$monto})",
            default => "Kobra · Movimiento de pago ({$monto})",
        };
    }

    private function buildBody(string $evento, array $datos): string
    {
        $lines = [
            'Notificación automática de Kobra',
            'Evento: '.$evento,
            'Monto: '.($datos['monto'] ?? '-'),
            'Pagador / Cliente: '.($datos['pagador'] ?? '-'),
            'Canal / Cuenta: '.($datos['canal'] ?? '-'),
            'Concepto: '.($datos['concepto'] ?? '-'),
            'Fecha: '.now('America/Lima')->format('d/m/Y H:i'),
        ];

        return implode("\n", $lines);
    }
}

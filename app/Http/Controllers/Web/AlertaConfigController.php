<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\AuditoriaEvento;
use App\Models\ConfiguracionAlerta;
use App\Models\User;
use App\Services\Notifications\PaymentAlertService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AlertaConfigController extends Controller
{
    public function __construct(
        private readonly PaymentAlertService $alertService,
    ) {}

    public function index(Request $request): Response
    {
        $empresaId = (string) $request->user()->empresa_id;

        $config = ConfiguracionAlerta::query()->firstOrCreate(
            ['empresa_id' => $empresaId],
            [
                'correo_habilitado' => false,
                'correo_remitente_nombre' => 'Kobra Alertas',
                'correo_remitente_email' => config('mail.from.address'),
                'usuarios_destinatarios' => [$request->user()->id],
                'correos_adicionales' => [],
                'telegram_habilitado' => false,
                'eventos' => ['pago.auto_conciliado', 'pago.en_revision', 'pago.manual'],
            ]
        );

        $usuarios = User::query()
            ->where('empresa_id', $empresaId)
            ->where('activo', true)
            ->orderBy('name')
            ->get(['id', 'name', 'email', 'rol']);

        $historial = AuditoriaEvento::query()
            ->where('evento', 'alerta.enviada')
            ->orderByDesc('id')
            ->limit(15)
            ->get()
            ->map(fn (AuditoriaEvento $ev): array => [
                'id' => $ev->id,
                'asunto' => (string) ($ev->metadata['asunto'] ?? 'Alerta de pago'),
                'evento_origen' => (string) ($ev->metadata['evento_origen'] ?? '-'),
                'canales' => $ev->metadata['canales'] ?? [],
                'created_at' => $ev->created_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
            ]);

        return Inertia::render('Configuracion/Alertas', [
            'config' => [
                'correo_habilitado' => $config->correo_habilitado,
                'correo_remitente_nombre' => $config->correo_remitente_nombre ?? 'Kobra Alertas',
                'correo_remitente_email' => $config->correo_remitente_email ?? '',
                'usuarios_destinatarios' => array_map('strval', $config->usuarios_destinatarios ?? []),
                'correos_adicionales' => implode(', ', $config->correos_adicionales ?? []),
                'telegram_habilitado' => $config->telegram_habilitado,
                'telegram_bot_token' => $config->telegram_bot_token ?? '',
                'telegram_chat_id' => $config->telegram_chat_id ?? '',
                'eventos' => $config->eventos ?? [],
            ],
            'usuarios' => $usuarios,
            'historial' => $historial,
            'mailDriver' => config('mail.default'),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'correo_habilitado' => ['required', 'boolean'],
            'correo_remitente_nombre' => ['nullable', 'string', 'max:120'],
            'correo_remitente_email' => ['nullable', 'email', 'max:150'],
            'usuarios_destinatarios' => ['nullable', 'array'],
            'usuarios_destinatarios.*' => ['uuid'],
            'correos_adicionales' => ['nullable', 'string', 'max:1000'],
            'telegram_habilitado' => ['required', 'boolean'],
            'telegram_bot_token' => ['nullable', 'string', 'max:180'],
            'telegram_chat_id' => ['nullable', 'string', 'max:80'],
            'eventos' => ['nullable', 'array'],
            'eventos.*' => ['string', 'in:pago.auto_conciliado,pago.en_revision,pago.manual'],
        ]);

        $extras = [];
        if (! empty($validated['correos_adicionales'])) {
            $parts = preg_split('/[,;\s]+/', $validated['correos_adicionales']) ?: [];
            foreach ($parts as $part) {
                $clean = strtolower(trim($part));
                if ($clean !== '' && filter_var($clean, FILTER_VALIDATE_EMAIL)) {
                    $extras[] = $clean;
                }
            }
        }

        ConfiguracionAlerta::query()->updateOrCreate(
            ['empresa_id' => (string) $request->user()->empresa_id],
            [
                'correo_habilitado' => (bool) $validated['correo_habilitado'],
                'correo_remitente_nombre' => $validated['correo_remitente_nombre'] ?: null,
                'correo_remitente_email' => $validated['correo_remitente_email'] ?: null,
                'usuarios_destinatarios' => array_values(array_unique(array_map('strval', $validated['usuarios_destinatarios'] ?? []))),
                'correos_adicionales' => array_values(array_unique($extras)),
                'telegram_habilitado' => (bool) $validated['telegram_habilitado'],
                'telegram_bot_token' => $validated['telegram_bot_token'] ? trim($validated['telegram_bot_token']) : null,
                'telegram_chat_id' => $validated['telegram_chat_id'] ? trim($validated['telegram_chat_id']) : null,
                'eventos' => array_values(array_unique($validated['eventos'] ?? [])),
            ]
        );

        return back()->with('success', 'Configuración de alertas guardada correctamente.');
    }

    public function testCorreo(Request $request): RedirectResponse
    {
        $config = ConfiguracionAlerta::query()
            ->where('empresa_id', (string) $request->user()->empresa_id)
            ->firstOrFail();

        $result = $this->alertService->sendTestEmail($config, (string) $request->user()->email);

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function testTelegram(Request $request): RedirectResponse
    {
        $config = ConfiguracionAlerta::query()
            ->where('empresa_id', (string) $request->user()->empresa_id)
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

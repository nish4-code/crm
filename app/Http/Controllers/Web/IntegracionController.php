<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\ApiTokenEmpresa;
use App\Models\WebhookEndpoint;
use App\Models\WebhookEntrega;
use App\Services\Webhooks\WebhookDispatcherService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class IntegracionController extends Controller
{
    public function __construct(
        private readonly WebhookDispatcherService $dispatcher,
    ) {}

    public function index(): Response
    {
        $webhooks = WebhookEndpoint::query()
            ->withCount('entregas')
            ->orderBy('nombre')
            ->get()
            ->map(fn (WebhookEndpoint $w): array => [
                'id' => $w->id,
                'nombre' => $w->nombre,
                'url' => $w->url,
                'secret_preview' => substr($w->secret_hmac, 0, 10).'...',
                'eventos' => $w->eventos,
                'activo' => $w->activo,
                'entregas_count' => $w->entregas_count,
                'ultimo_envio_at' => $w->ultimo_envio_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
                'ultimo_estado_http' => $w->ultimo_estado_http,
            ]);

        $entregas = WebhookEntrega::query()
            ->with('endpoint:id,nombre')
            ->orderByDesc('id')
            ->limit(30)
            ->get()
            ->map(fn (WebhookEntrega $e): array => [
                'id' => $e->id,
                'endpoint_nombre' => $e->endpoint?->nombre ?? 'Eliminado',
                'evento' => $e->evento,
                'estado_http' => $e->estado_http,
                'exitoso' => $e->exitoso,
                'respuesta' => $e->respuesta,
                'created_at' => $e->created_at?->setTimezone('America/Lima')->format('Y-m-d H:i:s'),
            ]);

        $apiTokens = ApiTokenEmpresa::query()
            ->orderByDesc('id')
            ->get()
            ->map(fn (ApiTokenEmpresa $t): array => [
                'id' => $t->id,
                'nombre' => $t->nombre,
                'token_prefix' => $t->token_prefix,
                'permisos' => $t->permisos,
                'activo' => $t->activo,
                'ultimo_uso_at' => $t->ultimo_uso_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
            ]);

        return Inertia::render('Configuracion/Integraciones', [
            'webhooks' => $webhooks,
            'entregas' => $entregas,
            'apiTokens' => $apiTokens,
        ]);
    }

    public function storeApiToken(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'nombre' => ['required', 'string', 'max:120'],
        ]);

        $plain = 'kbr_'.Str::random(40);

        ApiTokenEmpresa::query()->create([
            'nombre' => $validated['nombre'],
            'token_hash' => hash('sha256', $plain),
            'token_prefix' => substr($plain, 0, 14),
            'permisos' => ['clientes:rw', 'deudas:rw', 'pagos:r'],
            'activo' => true,
        ]);

        return back()
            ->with('success', 'Llave API pública generada. Guárdala ahora porque solo se muestra una vez.')
            ->with('generated_token', $plain)
            ->with('generated_device_name', 'API · '.$validated['nombre']);
    }

    public function destroyApiToken(ApiTokenEmpresa $apiToken): RedirectResponse
    {
        $apiToken->delete();

        return back()->with('success', 'Llave API revocada y eliminada.');
    }

    public function storeWebhook(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'nombre' => ['required', 'string', 'max:120'],
            'url' => ['required', 'url', 'max:255'],
            'eventos' => ['required', 'array', 'min:1'],
            'eventos.*' => ['string', 'in:pago.conciliado,deuda.pagada,deuda.vencida,suscripcion.suspendida'],
        ]);

        $secret = 'whsec_'.Str::random(36);

        WebhookEndpoint::query()->create([
            'nombre' => $validated['nombre'],
            'url' => $validated['url'],
            'secret_hmac' => $secret,
            'eventos' => array_values(array_unique($validated['eventos'])),
            'activo' => true,
        ]);

        return back()
            ->with('success', 'Webhook registrado. Guarda el secreto HMAC para verificar firmas.')
            ->with('generated_token', $secret)
            ->with('generated_device_name', $validated['nombre']);
    }

    public function toggleWebhook(WebhookEndpoint $webhook): RedirectResponse
    {
        $webhook->update(['activo' => ! $webhook->activo]);

        return back()->with('success', $webhook->activo ? 'Webhook activado.' : 'Webhook pausado.');
    }

    public function destroyWebhook(WebhookEndpoint $webhook): RedirectResponse
    {
        $webhook->delete();

        return back()->with('success', 'Endpoint webhook eliminado.');
    }

    public function testWebhook(WebhookEndpoint $webhook): RedirectResponse
    {
        $entrega = $this->dispatcher->sendToEndpoint($webhook, 'webhook.prueba', [
            'mensaje' => 'Prueba de conectividad desde CRM Cobros',
            'webhook_id' => $webhook->id,
        ]);

        return back()->with(
            $entrega->exitoso ? 'success' : 'error',
            $entrega->exitoso
                ? "Prueba enviada con éxito (HTTP {$entrega->estado_http})."
                : "El endpoint respondió con estado HTTP {$entrega->estado_http}."
        );
    }
}

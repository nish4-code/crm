<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\CompanyApiToken;
use App\Models\WebhookDelivery;
use App\Models\WebhookEndpoint;
use App\Services\Webhooks\WebhookDispatcherService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class IntegrationController extends Controller
{
    public function __construct(
        private readonly WebhookDispatcherService $dispatcher,
    ) {}

    public function index(): Response
    {
        $webhooks = WebhookEndpoint::query()
            ->withCount('deliveries')
            ->orderBy('name')
            ->get()
            ->map(fn (WebhookEndpoint $w): array => [
                'id' => $w->id,
                'name' => $w->name,
                'url' => $w->url,
                'secret_preview' => substr($w->hmac_secret, 0, 10).'...',
                'events' => $w->events,
                'is_active' => $w->is_active,
                'deliveries_count' => $w->deliveries_count,
                'last_sent_at' => $w->last_sent_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
                'last_http_status' => $w->last_http_status,
            ]);

        $deliveries = WebhookDelivery::query()
            ->with('endpoint:id,name')
            ->orderByDesc('id')
            ->limit(30)
            ->get()
            ->map(fn (WebhookDelivery $e): array => [
                'id' => $e->id,
                'endpoint_name' => $e->endpoint?->name ?? 'Eliminado',
                'event' => $e->event,
                'http_status' => $e->http_status,
                'succeeded' => $e->succeeded,
                'response_body' => $e->response_body,
                'created_at' => $e->created_at?->setTimezone('America/Lima')->format('Y-m-d H:i:s'),
            ]);

        $apiTokens = CompanyApiToken::query()
            ->orderByDesc('id')
            ->get()
            ->map(fn (CompanyApiToken $t): array => [
                'id' => $t->id,
                'name' => $t->name,
                'token_prefix' => $t->token_prefix,
                'abilities' => $t->abilities,
                'is_active' => $t->is_active,
                'last_used_at' => $t->last_used_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
            ]);

        return Inertia::render('Settings/Integrations', [
            'webhooks' => $webhooks,
            'deliveries' => $deliveries,
            'apiTokens' => $apiTokens,
        ]);
    }

    public function storeApiToken(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
        ]);

        $plain = 'kbr_'.Str::random(40);

        CompanyApiToken::query()->create([
            'name' => $validated['name'],
            'token_hash' => hash('sha256', $plain),
            'token_prefix' => substr($plain, 0, 14),
            'abilities' => ['clients:rw', 'debts:rw', 'payments:r'],
            'is_active' => true,
        ]);

        return back()
            ->with('success', 'Llave API pública generada. Guárdala ahora porque solo se muestra una vez.')
            ->with('generated_token', $plain)
            ->with('generated_device_name', 'API · '.$validated['name']);
    }

    public function destroyApiToken(CompanyApiToken $apiToken): RedirectResponse
    {
        $apiToken->delete();

        return back()->with('success', 'Llave API revocada y eliminada.');
    }

    public function storeWebhook(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'url' => ['required', 'url', 'max:255'],
            'events' => ['required', 'array', 'min:1'],
            'events.*' => ['string', 'in:payment.reconciled,debt.paid,debt.overdue,subscription.suspended'],
        ]);

        $secret = 'whsec_'.Str::random(36);

        WebhookEndpoint::query()->create([
            'name' => $validated['name'],
            'url' => $validated['url'],
            'hmac_secret' => $secret,
            'events' => array_values(array_unique($validated['events'])),
            'is_active' => true,
        ]);

        return back()
            ->with('success', 'Webhook registrado. Guarda el secreto HMAC para verificar firmas.')
            ->with('generated_token', $secret)
            ->with('generated_device_name', $validated['name']);
    }

    public function toggleWebhook(WebhookEndpoint $webhook): RedirectResponse
    {
        $webhook->update(['is_active' => ! $webhook->is_active]);

        return back()->with('success', $webhook->is_active ? 'Webhook activado.' : 'Webhook pausado.');
    }

    public function destroyWebhook(WebhookEndpoint $webhook): RedirectResponse
    {
        $webhook->delete();

        return back()->with('success', 'Endpoint webhook eliminado.');
    }

    public function testWebhook(WebhookEndpoint $webhook): RedirectResponse
    {
        $delivery = $this->dispatcher->sendToEndpoint($webhook, 'webhook.test', [
            'message' => 'Prueba de conectividad desde Kobra',
            'webhook_id' => $webhook->id,
        ]);

        return back()->with(
            $delivery->succeeded ? 'success' : 'error',
            $delivery->succeeded
                ? "Prueba enviada con éxito (HTTP {$delivery->http_status})."
                : "El endpoint respondió con estado HTTP {$delivery->http_status}."
        );
    }
}

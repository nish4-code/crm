<?php

namespace App\Services\Webhooks;

use App\Models\WebhookEndpoint;
use App\Models\WebhookEntrega;
use Illuminate\Support\Facades\Http;
use Throwable;

final class WebhookDispatcherService
{
    public function signPayload(string $jsonPayload, string $secret): string
    {
        return hash_hmac('sha256', $jsonPayload, $secret);
    }

    public function sendToEndpoint(WebhookEndpoint $endpoint, string $evento, array $payload): WebhookEntrega
    {
        $body = json_encode([
            'evento' => $evento,
            'timestamp' => now()->toIso8601String(),
            'data' => $payload,
        ], JSON_THROW_ON_ERROR);

        $signature = $this->signPayload($body, $endpoint->secret_hmac);
        $statusCode = null;
        $ok = false;
        $responseBody = null;

        try {
            $response = Http::timeout(5)
                ->withHeaders([
                    'Content-Type' => 'application/json',
                    'X-Cobros-Event' => $evento,
                    'X-Cobros-Signature' => 'sha256='.$signature,
                ])
                ->withBody($body, 'application/json')
                ->post($endpoint->url);

            $statusCode = $response->status();
            $ok = $response->successful();
            $responseBody = substr($response->body(), 0, 500);
        } catch (Throwable $exception) {
            $statusCode = 0;
            $ok = false;
            $responseBody = substr($exception->getMessage(), 0, 500);
        }

        $endpoint->forceFill([
            'ultimo_envio_at' => now(),
            'ultimo_estado_http' => $statusCode,
        ])->save();

        return WebhookEntrega::query()->create([
            'empresa_id' => $endpoint->empresa_id,
            'webhook_endpoint_id' => $endpoint->id,
            'evento' => $evento,
            'payload' => $payload,
            'estado_http' => $statusCode,
            'exitoso' => $ok,
            'respuesta' => $responseBody,
            'created_at' => now(),
        ]);
    }
}

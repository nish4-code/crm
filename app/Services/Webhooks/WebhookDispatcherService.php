<?php

namespace App\Services\Webhooks;

use App\Models\WebhookDelivery;
use App\Models\WebhookEndpoint;
use Illuminate\Support\Facades\Http;
use Throwable;

final class WebhookDispatcherService
{
    public function signPayload(string $jsonPayload, string $secret): string
    {
        return hash_hmac('sha256', $jsonPayload, $secret);
    }

    public function sendToEndpoint(WebhookEndpoint $endpoint, string $event, array $payload): WebhookDelivery
    {
        $body = json_encode([
            'event' => $event,
            'timestamp' => now()->toIso8601String(),
            'data' => $payload,
        ], JSON_THROW_ON_ERROR);

        $signature = $this->signPayload($body, $endpoint->hmac_secret);
        $statusCode = null;
        $ok = false;
        $responseBody = null;

        try {
            $response = Http::timeout(5)
                ->withHeaders([
                    'Content-Type' => 'application/json',
                    'X-Kobra-Event' => $event,
                    'X-Kobra-Signature' => 'sha256='.$signature,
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
            'last_sent_at' => now(),
            'last_http_status' => $statusCode,
        ])->save();

        return WebhookDelivery::query()->create([
            'company_id' => $endpoint->company_id,
            'webhook_endpoint_id' => $endpoint->id,
            'event' => $event,
            'payload' => $payload,
            'http_status' => $statusCode,
            'succeeded' => $ok,
            'response_body' => $responseBody,
            'created_at' => now(),
        ]);
    }
}

<?php

namespace App\Jobs;

use App\Models\WebhookEndpoint;
use App\Services\Webhooks\WebhookDispatcherService;
use App\Support\EmpresaContext;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class DispatchEmpresaWebhooksJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(
        public readonly string $empresaId,
        public readonly string $evento,
        public readonly array $payload,
    ) {}

    public function backoff(): array
    {
        return [15, 60, 300];
    }

    public function handle(WebhookDispatcherService $dispatcher): void
    {
        EmpresaContext::runWith($this->empresaId, function () use ($dispatcher): void {
            $endpoints = WebhookEndpoint::query()
                ->where('empresa_id', $this->empresaId)
                ->where('activo', true)
                ->get();

            foreach ($endpoints as $endpoint) {
                if (in_array($this->evento, $endpoint->eventos ?? [], true)) {
                    $dispatcher->sendToEndpoint($endpoint, $this->evento, $this->payload);
                }
            }
        });
    }
}

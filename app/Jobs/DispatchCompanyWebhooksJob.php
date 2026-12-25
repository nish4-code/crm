<?php

namespace App\Jobs;

use App\Models\WebhookEndpoint;
use App\Services\Webhooks\WebhookDispatcherService;
use App\Support\CompanyContext;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class DispatchCompanyWebhooksJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(
        public readonly string $companyId,
        public readonly string $event,
        public readonly array $payload,
    ) {}

    public function backoff(): array
    {
        return [15, 60, 300];
    }

    public function handle(WebhookDispatcherService $dispatcher): void
    {
        CompanyContext::runWith($this->companyId, function () use ($dispatcher): void {
            $endpoints = WebhookEndpoint::query()
                ->where('company_id', $this->companyId)
                ->where('is_active', true)
                ->get();

            foreach ($endpoints as $endpoint) {
                if (in_array($this->event, $endpoint->events ?? [], true)) {
                    $dispatcher->sendToEndpoint($endpoint, $this->event, $this->payload);
                }
            }
        });
    }
}

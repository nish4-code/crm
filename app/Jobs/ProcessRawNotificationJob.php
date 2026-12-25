<?php

namespace App\Jobs;

use App\Enums\NotificationStatus;
use App\Models\RawNotification;
use App\Services\Reconciliation\ReconciliationEngine;
use App\Support\CompanyContext;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class ProcessRawNotificationJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 4;

    public int $maxExceptions = 3;

    public function __construct(
        public readonly string $rawNotificationId,
    ) {}

    public function backoff(): array
    {
        return [10, 60, 300];
    }

    public function handle(ReconciliationEngine $engine): void
    {
        $notification = RawNotification::withoutGlobalScope('company')
            ->with('receivingAccount')
            ->find($this->rawNotificationId);

        if ($notification === null || $notification->receivedPayment()->withoutGlobalScope('company')->exists()) {
            return;
        }

        try {
            CompanyContext::runWith($notification->company_id, function () use ($engine, $notification): void {
                $engine->processNotification($notification);
            });
        } catch (Throwable $exception) {
            $notification->forceFill([
                'processing_status' => NotificationStatus::Failed,
                'error_detail' => $exception->getMessage(),
                'processed_at' => now(),
            ])->save();

            throw $exception;
        }
    }
}

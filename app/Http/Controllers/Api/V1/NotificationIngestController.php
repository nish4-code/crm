<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\NotificationStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreNotificationRequest;
use App\Jobs\ProcessRawNotificationJob;
use App\Models\Device;
use App\Models\RawNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;

class NotificationIngestController extends Controller
{
    public function store(StoreNotificationRequest $request): JsonResponse
    {
        $device = $request->attributes->get('device');

        if (! $device instanceof Device) {
            return response()->json(['message' => 'Dispositivo no encontrado en el contexto.'], 401);
        }

        $validated = $request->validated();
        $sourceApp = $validated['source_app'];
        $title = trim($validated['title']);
        $body = trim($validated['body']);
        $deviceTimestamp = (string) ($validated['device_timestamp'] ?? '');

        $dedupeHash = hash('sha256', implode('|', [
            (string) $device->id,
            $sourceApp,
            $title,
            $body,
            $deviceTimestamp,
        ]));

        $inserted = RawNotification::query()->insertOrIgnore([
            'id' => (string) Str::uuid7(),
            'company_id' => $device->company_id,
            'device_id' => $device->id,
            'receiving_account_id' => $device->receiving_account_id,
            'source_app' => $sourceApp,
            'raw_title' => $title,
            'raw_body' => $body,
            'raw_payload' => json_encode($validated, JSON_THROW_ON_ERROR),
            'dedupe_hash' => $dedupeHash,
            'processing_status' => NotificationStatus::Received->value,
            'received_at' => now(),
        ]);

        $notificationId = (string) RawNotification::query()
            ->where('company_id', $device->company_id)
            ->where('dedupe_hash', $dedupeHash)
            ->value('id');

        if ($inserted === 0) {
            return response()->json([
                'status' => 'duplicate_ignored',
                'notification_id' => $notificationId,
            ], 200);
        }

        ProcessRawNotificationJob::dispatch($notificationId)->onQueue('reconciliation');

        return response()->json([
            'status' => 'queued',
            'notification_id' => $notificationId,
        ], 202);
    }
}

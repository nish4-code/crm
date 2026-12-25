<?php

namespace App\Console\Commands;

use App\Models\AuditEvent;
use App\Models\Device;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;

class CheckDeviceHealthCommand extends Command
{
    protected $signature = 'kobra:check-devices {--minutes=180}';

    protected $description = 'Detecta dispositivos activos sin ping reciente y registra alertas en auditoría';

    public function handle(): int
    {
        $threshold = (int) $this->option('minutes');
        $cutoff = CarbonImmutable::now()->subMinutes($threshold);

        $offline = Device::withoutGlobalScope('company')
            ->where('is_active', true)
            ->where(function ($query) use ($cutoff): void {
                $query->whereNull('last_ping_at')
                    ->orWhere('last_ping_at', '<', $cutoff);
            })
            ->get();

        foreach ($offline as $device) {
            AuditEvent::withoutGlobalScope('company')->create([
                'company_id' => $device->company_id,
                'user_id' => null,
                'event' => 'device.offline',
                'entity_type' => Device::class,
                'entity_id' => $device->id,
                'metadata' => [
                    'name' => $device->name,
                    'last_ping_at' => $device->last_ping_at?->toIso8601String(),
                    'threshold_minutes' => $threshold,
                ],
                'created_at' => now(),
            ]);
        }

        $this->info("Dispositivos en alerta detectados: {$offline->count()}.");

        return self::SUCCESS;
    }
}

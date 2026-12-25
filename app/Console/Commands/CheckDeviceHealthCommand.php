<?php

namespace App\Console\Commands;

use App\Models\AuditoriaEvento;
use App\Models\Dispositivo;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;

class CheckDeviceHealthCommand extends Command
{
    protected $signature = 'crm:verificar-dispositivos {--minutos=180}';

    protected $description = 'Detecta dispositivos activos sin ping reciente y registra alertas en auditoria';

    public function handle(): int
    {
        $umbral = (int) $this->option('minutos');
        $cutoff = CarbonImmutable::now()->subMinutes($umbral);

        $sinSenal = Dispositivo::withoutGlobalScope('empresa')
            ->where('activo', true)
            ->where(function ($query) use ($cutoff): void {
                $query->whereNull('ultimo_ping_at')
                    ->orWhere('ultimo_ping_at', '<', $cutoff);
            })
            ->get();

        foreach ($sinSenal as $dispositivo) {
            AuditoriaEvento::withoutGlobalScope('empresa')->create([
                'empresa_id' => $dispositivo->empresa_id,
                'usuario_id' => null,
                'evento' => 'dispositivo.sin_senal',
                'entidad_tipo' => Dispositivo::class,
                'entidad_id' => $dispositivo->id,
                'metadata' => [
                    'nombre' => $dispositivo->nombre,
                    'ultimo_ping_at' => $dispositivo->ultimo_ping_at?->toIso8601String(),
                    'umbral_minutos' => $umbral,
                ],
                'created_at' => now(),
            ]);
        }

        $this->info("Dispositivos en alerta detectados: {$sinSenal->count()}.");

        return self::SUCCESS;
    }
}

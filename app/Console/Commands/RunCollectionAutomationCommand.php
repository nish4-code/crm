<?php

namespace App\Console\Commands;

use App\Enums\DeudaEstado;
use App\Models\Deuda;
use App\Models\Empresa;
use App\Models\PromesaPago;
use App\Models\ReglaCobranza;
use App\Services\Collections\CollectionNotificationService;
use App\Support\EmpresaContext;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;

class RunCollectionAutomationCommand extends Command
{
    protected $signature = 'crm:procesar-cobranza';

    protected $description = 'Ejecuta las reglas automáticas de cobranza según días relativos al vencimiento';

    public function handle(CollectionNotificationService $notificationService): int
    {
        $today = CarbonImmutable::now('America/Lima')->startOfDay();
        $totalAcciones = 0;

        Empresa::query()
            ->where('activo', true)
            ->cursor()
            ->each(function (Empresa $empresa) use ($today, $notificationService, &$totalAcciones): void {
                EmpresaContext::runWith($empresa->id, function () use ($today, $notificationService, &$totalAcciones): void {
                    $reglas = ReglaCobranza::query()->where('activo', true)->get();

                    foreach ($reglas as $regla) {
                        $targetDate = $today->subDays($regla->dias_relativos)->format('Y-m-d');

                        $deudas = Deuda::query()
                            ->with(['cliente', 'suscripcion'])
                            ->whereIn('estado', [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada])
                            ->whereDate('vencimiento', $targetDate)
                            ->get();

                        foreach ($deudas as $deuda) {
                            $tienePromesaVigente = PromesaPago::query()
                                ->where('deuda_id', $deuda->id)
                                ->where('estado', 'vigente')
                                ->whereDate('fecha_limite', '>=', $today->format('Y-m-d'))
                                ->exists();

                            if ($tienePromesaVigente) {
                                continue;
                            }

                            if ($regla->accion === 'suspender_suscripcion' && $deuda->suscripcion !== null) {
                                $deuda->suscripcion->update(['estado' => 'suspendida']);
                                $totalAcciones++;
                                continue;
                            }

                            if ($deuda->cliente !== null) {
                                $template = $regla->mensaje_plantilla ?: 'Hola {cliente}, te recordamos tu cuota "{concepto}" por {monto} (vencimiento {vencimiento}).';
                                $mensaje = $notificationService->renderTemplate($template, $deuda->cliente, $deuda, config('app.url'));
                                $notificationService->dispatch($deuda->cliente, $deuda, $regla->canal, $mensaje, null);
                                $totalAcciones++;
                            }
                        }
                    }
                });
            });

        $this->info("Automatización ejecutada. Acciones aplicadas: {$totalAcciones}.");

        return self::SUCCESS;
    }
}

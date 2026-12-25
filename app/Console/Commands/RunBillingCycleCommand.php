<?php

namespace App\Console\Commands;

use App\Models\Empresa;
use App\Services\Billing\SubscriptionBillingService;
use App\Support\EmpresaContext;
use Illuminate\Console\Command;

class RunBillingCycleCommand extends Command
{
    protected $signature = 'crm:generar-cuotas';

    protected $description = 'Genera cuotas recurrentes pendientes para todas las empresas activas';

    public function handle(SubscriptionBillingService $billingService): int
    {
        $totalGeneradas = 0;

        Empresa::query()
            ->where('activo', true)
            ->cursor()
            ->each(function (Empresa $empresa) use ($billingService, &$totalGeneradas): void {
                EmpresaContext::runWith($empresa->id, function () use ($billingService, &$totalGeneradas): void {
                    $result = $billingService->generarCuotasPendientes();
                    $totalGeneradas += $result['generadas'];
                });
            });

        $this->info("Ciclo completado. Total cuotas generadas: {$totalGeneradas}.");

        return self::SUCCESS;
    }
}

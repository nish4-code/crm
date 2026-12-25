<?php

namespace App\Console\Commands;

use App\Models\Company;
use App\Services\Billing\SubscriptionBillingService;
use App\Support\CompanyContext;
use Illuminate\Console\Command;

class RunBillingCycleCommand extends Command
{
    protected $signature = 'kobra:generate-installments';

    protected $description = 'Genera cuotas recurrentes pendientes para todas las empresas activas';

    public function handle(SubscriptionBillingService $billingService): int
    {
        $totalGenerated = 0;

        Company::query()
            ->where('is_active', true)
            ->cursor()
            ->each(function (Company $company) use ($billingService, &$totalGenerated): void {
                CompanyContext::runWith($company->id, function () use ($billingService, &$totalGenerated): void {
                    $result = $billingService->generatePendingInstallments();
                    $totalGenerated += $result['generated'];
                });
            });

        $this->info("Ciclo completado. Total cuotas generadas: {$totalGenerated}.");

        return self::SUCCESS;
    }
}

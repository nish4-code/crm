<?php

namespace App\Console\Commands;

use App\Enums\DebtStatus;
use App\Models\CollectionRule;
use App\Models\Company;
use App\Models\Debt;
use App\Models\PaymentPromise;
use App\Services\Collections\CollectionNotificationService;
use App\Support\CompanyContext;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;

class RunCollectionAutomationCommand extends Command
{
    protected $signature = 'kobra:process-collections';

    protected $description = 'Ejecuta las reglas automáticas de cobranza según días relativos al vencimiento';

    public function handle(CollectionNotificationService $notificationService): int
    {
        $today = CarbonImmutable::now('America/Lima')->startOfDay();
        $totalActions = 0;

        Company::query()
            ->where('is_active', true)
            ->cursor()
            ->each(function (Company $company) use ($today, $notificationService, &$totalActions): void {
                CompanyContext::runWith($company->id, function () use ($today, $notificationService, &$totalActions): void {
                    $rules = CollectionRule::query()->where('is_active', true)->get();

                    foreach ($rules as $rule) {
                        $targetDate = $today->subDays($rule->relative_days)->format('Y-m-d');

                        $debts = Debt::query()
                            ->with(['client', 'subscription'])
                            ->whereIn('status', [DebtStatus::Pending, DebtStatus::PartiallyPaid])
                            ->whereDate('due_date', $targetDate)
                            ->get();

                        foreach ($debts as $debt) {
                            $hasActivePromise = PaymentPromise::query()
                                ->where('debt_id', $debt->id)
                                ->where('status', 'active')
                                ->whereDate('due_date', '>=', $today->format('Y-m-d'))
                                ->exists();

                            if ($hasActivePromise) {
                                continue;
                            }

                            if ($rule->action === 'suspend_subscription' && $debt->subscription !== null) {
                                $debt->subscription->update(['status' => 'suspended']);
                                $totalActions++;
                                continue;
                            }

                            if ($debt->client !== null) {
                                $template = $rule->message_template ?: 'Hola {cliente}, te recordamos tu cuota "{concepto}" por {monto} (vencimiento {vencimiento}).';
                                $message = $notificationService->renderTemplate($template, $debt->client, $debt, config('app.url'));
                                $notificationService->dispatch($debt->client, $debt, $rule->channel, $message, null);
                                $totalActions++;
                            }
                        }
                    }
                });
            });

        $this->info("Automatización ejecutada. Acciones aplicadas: {$totalActions}.");

        return self::SUCCESS;
    }
}

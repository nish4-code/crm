<?php

namespace App\Services\Billing;

use App\Enums\DebtStatus;
use App\Models\Client;
use App\Models\Debt;
use App\Models\Subscription;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class SubscriptionBillingService
{
    public function generatePendingInstallments(?CarbonImmutable $cutoffDate = null): array
    {
        $cutoff = ($cutoffDate ?? CarbonImmutable::now('America/Lima'))->addDays(7)->endOfDay();

        $subscriptions = Subscription::query()
            ->with(['plan', 'client'])
            ->where('status', 'active')
            ->whereDate('next_due_date', '<=', $cutoff->format('Y-m-d'))
            ->get();

        $generated = 0;
        $totalAmountCents = 0;

        foreach ($subscriptions as $subscription) {
            if (! $subscription->plan || ! $subscription->client?->is_active) {
                continue;
            }

            $dueDate = CarbonImmutable::parse($subscription->next_due_date);
            $period = $dueDate->format('Y-m');

            if ($subscription->last_generated_period === $period) {
                continue;
            }

            $amountCents = (int) ($subscription->custom_amount_cents ?? $subscription->plan->amount_cents);

            DB::transaction(function () use ($subscription, $dueDate, $period, $amountCents, &$generated, &$totalAmountCents): void {
                $client = Client::query()->lockForUpdate()->findOrFail($subscription->client_id);
                $creditApplied = min((int) $client->credit_balance_cents, $amountCents);
                $pendingBalance = max(0, $amountCents - $creditApplied);

                if ($creditApplied > 0) {
                    $client->decrement('credit_balance_cents', $creditApplied);
                }

                $status = $pendingBalance === 0
                    ? DebtStatus::Paid
                    : ($creditApplied > 0 ? DebtStatus::PartiallyPaid : DebtStatus::Pending);

                Debt::query()->create([
                    'company_id' => $subscription->company_id,
                    'client_id' => $subscription->client_id,
                    'subscription_id' => $subscription->id,
                    'concept' => $subscription->plan->name.' - '.$dueDate->format('m/Y'),
                    'amount_cents' => $amountCents,
                    'paid_amount_cents' => $creditApplied,
                    'pending_balance_cents' => $pendingBalance,
                    'due_date' => $dueDate->format('Y-m-d'),
                    'status' => $status,
                    'paid_at' => $pendingBalance === 0 ? now() : null,
                ]);

                $nextDate = $this->calculateNextDate($dueDate, $subscription->plan->billing_cycle, $subscription->due_day);

                $subscription->forceFill([
                    'last_generated_period' => $period,
                    'next_due_date' => $nextDate->format('Y-m-d'),
                ])->save();

                $generated++;
                $totalAmountCents += $amountCents;
            });
        }

        return [
            'generated' => $generated,
            'total_amount_cents' => $totalAmountCents,
        ];
    }

    private function calculateNextDate(CarbonImmutable $current, string $billingCycle, int $day): CarbonImmutable
    {
        return match ($billingCycle) {
            'weekly' => $current->addWeek(),
            'biweekly' => $current->addDays(15),
            'yearly' => $current->addYear(),
            default => $current->addMonthNoOverflow()->day(min($day, $current->addMonthNoOverflow()->daysInMonth)),
        };
    }
}

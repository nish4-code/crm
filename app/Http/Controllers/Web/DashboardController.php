<?php

namespace App\Http\Controllers\Web;

use App\Enums\DebtStatus;
use App\Enums\PaymentStatus;
use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Company;
use App\Models\Debt;
use App\Models\Device;
use App\Models\PaymentPromise;
use App\Models\PortalVoucher;
use App\Models\ReceivedPayment;
use App\Models\ReceivingAccount;
use App\Models\SupportTicket;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function index(): Response
    {
        $tz = 'America/Lima';
        $now = CarbonImmutable::now($tz);
        $startOfToday = $now->startOfDay();
        $startOfMonth = $now->startOfMonth();
        $startOfPrevMonth = $now->subMonthNoOverflow()->startOfMonth();
        $endOfPrevMonth = $now->subMonthNoOverflow()->endOfMonth();
        $startOf14Days = $now->subDays(13)->startOfDay();
        $todayDate = $now->format('Y-m-d');
        $d15 = $now->subDays(15)->format('Y-m-d');
        $d30 = $now->subDays(30)->format('Y-m-d');

        $auto = PaymentStatus::AutoReconciled->value;
        $assigned = PaymentStatus::Assigned->value;
        $inReview = PaymentStatus::InReview->value;
        $pending = DebtStatus::Pending->value;
        $partial = DebtStatus::PartiallyPaid->value;
        $underReview = DebtStatus::UnderReview->value;

        $paymentsKpi = ReceivedPayment::query()
            ->selectRaw(
                'coalesce(sum(case when status in (?, ?) and payment_date >= ? then amount_cents else 0 end), 0) as collected_month_cents,
                coalesce(sum(case when status in (?, ?) and payment_date between ? and ? then amount_cents else 0 end), 0) as collected_prev_month_cents,
                coalesce(sum(case when status in (?, ?) and payment_date >= ? then amount_cents else 0 end), 0) as reconciled_today_cents,
                sum(case when status in (?, ?) and payment_date >= ? then 1 else 0 end) as month_payments_count,
                sum(case when status = ? and payment_date >= ? then 1 else 0 end) as auto_reconciled_month_count,
                sum(case when status = ? then 1 else 0 end) as pending_review_count',
                [
                    $auto, $assigned, $startOfMonth,
                    $auto, $assigned, $startOfPrevMonth, $endOfPrevMonth,
                    $auto, $assigned, $startOfToday,
                    $auto, $assigned, $startOfMonth,
                    $auto, $startOfMonth,
                    $inReview,
                ]
            )
            ->first();

        $debtsKpi = Debt::query()
            ->selectRaw(
                'coalesce(sum(case when status in (?, ?, ?) then pending_balance_cents else 0 end), 0) as pending_collection_cents,
                coalesce(sum(case when status in (?, ?, ?) and due_date < ? then pending_balance_cents else 0 end), 0) as overdue_cents,
                sum(case when status in (?, ?, ?) and due_date < ? then 1 else 0 end) as overdue_count,
                coalesce(sum(case when status in (?, ?, ?) and due_date >= ? then pending_balance_cents else 0 end), 0) as current_cents,
                sum(case when status in (?, ?, ?) and due_date >= ? then 1 else 0 end) as current_count,
                coalesce(sum(case when status in (?, ?, ?) and due_date < ? and due_date >= ? then pending_balance_cents else 0 end), 0) as overdue_1_15_cents,
                sum(case when status in (?, ?, ?) and due_date < ? and due_date >= ? then 1 else 0 end) as overdue_1_15_count,
                coalesce(sum(case when status in (?, ?, ?) and due_date < ? and due_date >= ? then pending_balance_cents else 0 end), 0) as overdue_16_30_cents,
                sum(case when status in (?, ?, ?) and due_date < ? and due_date >= ? then 1 else 0 end) as overdue_16_30_count,
                coalesce(sum(case when status in (?, ?, ?) and due_date < ? then pending_balance_cents else 0 end), 0) as overdue_30_plus_cents,
                sum(case when status in (?, ?, ?) and due_date < ? then 1 else 0 end) as overdue_30_plus_count',
                [
                    $pending, $partial, $underReview,
                    $pending, $partial, $underReview, $todayDate,
                    $pending, $partial, $underReview, $todayDate,
                    $pending, $partial, $underReview, $todayDate,
                    $pending, $partial, $underReview, $todayDate,
                    $pending, $partial, $underReview, $todayDate, $d15,
                    $pending, $partial, $underReview, $todayDate, $d15,
                    $pending, $partial, $underReview, $d15, $d30,
                    $pending, $partial, $underReview, $d15, $d30,
                    $pending, $partial, $underReview, $d30,
                    $pending, $partial, $underReview, $d30,
                ]
            )
            ->first();

        $aging = [
            [
                'bucket' => 'Al día',
                'amount_cents' => (int) ($debtsKpi->current_cents ?? 0),
                'count' => (int) ($debtsKpi->current_count ?? 0),
                'color' => '#059669',
            ],
            [
                'bucket' => '1–15 días',
                'amount_cents' => (int) ($debtsKpi->overdue_1_15_cents ?? 0),
                'count' => (int) ($debtsKpi->overdue_1_15_count ?? 0),
                'color' => '#d97706',
            ],
            [
                'bucket' => '16–30 días',
                'amount_cents' => (int) ($debtsKpi->overdue_16_30_cents ?? 0),
                'count' => (int) ($debtsKpi->overdue_16_30_count ?? 0),
                'color' => '#ea580c',
            ],
            [
                'bucket' => '+30 días',
                'amount_cents' => (int) ($debtsKpi->overdue_30_plus_cents ?? 0),
                'count' => (int) ($debtsKpi->overdue_30_plus_count ?? 0),
                'color' => '#dc2626',
            ],
        ];

        $topDelinquents = Debt::query()
            ->join('clients', 'clients.id', '=', 'debts.client_id')
            ->whereIn('debts.status', [$pending, $partial, $underReview])
            ->whereDate('debts.due_date', '<', $todayDate)
            ->selectRaw(
                'clients.id as client_id,
                clients.full_name,
                clients.phone,
                count(debts.id) as overdue_debts_count,
                coalesce(sum(debts.pending_balance_cents), 0) as overdue_debt_cents'
            )
            ->groupBy('clients.id', 'clients.full_name', 'clients.phone')
            ->orderByDesc('overdue_debt_cents')
            ->limit(5)
            ->get()
            ->map(fn ($row): array => [
                'client_id' => (string) $row->client_id,
                'full_name' => (string) $row->full_name,
                'phone' => $row->phone,
                'overdue_debts_count' => (int) $row->overdue_debts_count,
                'overdue_debt_cents' => (int) $row->overdue_debt_cents,
            ]);

        $dailyTotals = $this->aggregateDailyPayments($startOf14Days, $tz);

        $dailySeries = [];
        for ($i = 13; $i >= 0; $i--) {
            $day = $now->subDays($i);
            $dayKey = $day->format('Y-m-d');
            $bucket = $dailyTotals[$dayKey] ?? ['amount_cents' => 0, 'count' => 0];

            $dailySeries[] = [
                'date' => $dayKey,
                'label' => $day->format('d/m'),
                'amount_cents' => $bucket['amount_cents'],
                'count' => $bucket['count'],
            ];
        }

        $recentPayments = ReceivedPayment::query()
            ->with(['receivingAccount:id,name', 'debt.client:id,full_name'])
            ->orderByDesc('payment_date')
            ->limit(8)
            ->get()
            ->map(fn (ReceivedPayment $payment): array => [
                'id' => $payment->id,
                'payer_raw' => $payment->payer_raw ?? 'Sin identificar',
                'amount_cents' => $payment->amount_cents ?? 0,
                'provider' => $payment->provider,
                'account_name' => $payment->receivingAccount?->name ?? 'Sin cuenta',
                'client_name' => $payment->debt?->client?->full_name,
                'status' => $payment->status->value,
                'review_reason' => $payment->review_reason?->value,
                'payment_date' => $payment->payment_date->setTimezone($tz)->toIso8601String(),
            ]);

        $totalsByAccount = ReceivedPayment::query()
            ->selectRaw(
                'receiving_account_id,
                coalesce(sum(case when payment_date >= ? then amount_cents else 0 end), 0) as today_total_cents,
                coalesce(sum(amount_cents), 0) as month_total_cents,
                count(*) as month_count',
                [$startOfToday]
            )
            ->whereIn('status', [PaymentStatus::AutoReconciled, PaymentStatus::Assigned])
            ->where('payment_date', '>=', $startOfMonth)
            ->groupBy('receiving_account_id')
            ->get()
            ->keyBy('receiving_account_id');

        $accounts = ReceivingAccount::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'provider', 'identifier'])
            ->map(function (ReceivingAccount $account) use ($totalsByAccount): array {
                $stats = $totalsByAccount->get($account->id);

                return [
                    'id' => $account->id,
                    'name' => $account->name,
                    'provider' => $account->provider,
                    'identifier' => $account->identifier,
                    'today_total_cents' => (int) ($stats->today_total_cents ?? 0),
                    'month_total_cents' => (int) ($stats->month_total_cents ?? 0),
                    'month_count' => (int) ($stats->month_count ?? 0),
                ];
            });

        $devices = Device::query()
            ->with('receivingAccount:id,name')
            ->orderBy('name')
            ->get()
            ->map(function (Device $device) use ($now, $tz): array {
                $lastPing = $device->last_ping_at?->setTimezone($tz);
                $minutesSincePing = $lastPing ? (int) $lastPing->diffInMinutes($now) : null;

                $health = 'inactive';
                if ($device->is_active && $minutesSincePing !== null) {
                    if ($minutesSincePing <= 30) {
                        $health = 'active';
                    } elseif ($minutesSincePing <= 180) {
                        $health = 'warning';
                    } else {
                        $health = 'offline';
                    }
                }

                return [
                    'id' => $device->id,
                    'name' => $device->name,
                    'account_name' => $device->receivingAccount?->name ?? 'Sin cuenta',
                    'is_active' => $device->is_active,
                    'health' => $health,
                    'minutes_since_ping' => $minutesSincePing,
                    'last_ping_at' => $lastPing?->toIso8601String(),
                ];
            });

        $pendingCents = (int) ($debtsKpi->pending_collection_cents ?? 0);
        $overdueCents = (int) ($debtsKpi->overdue_cents ?? 0);
        $delinquencyPct = $pendingCents > 0 ? (int) round(($overdueCents / $pendingCents) * 100) : 0;

        $company = auth()->user()?->company_id
            ? Company::query()->find(auth()->user()->company_id)
            : null;

        $todayAttention = [
            'pending_vouchers' => PortalVoucher::query()->where('status', 'pending')->count(),
            'payments_in_review' => (int) ($paymentsKpi->pending_review_count ?? 0),
            'promises_due_today' => PaymentPromise::query()
                ->where('status', 'active')
                ->whereDate('due_date', '<=', $todayDate)
                ->count(),
            'open_tickets' => SupportTicket::query()
                ->whereIn('status', ['open', 'in_progress'])
                ->count(),
        ];

        $onboarding = [
            'has_account' => $accounts->count() > 0,
            'has_device' => $devices->count() > 0,
            'has_clients' => Client::query()->exists(),
            'has_brand' => (bool) (
                $company?->logo_path ||
                $company?->support_whatsapp ||
                ($company?->portal_color && $company->portal_color !== '#09090b')
            ),
        ];

        return Inertia::render('Dashboard/Index', [
            'kpis' => [
                'collected_month_cents' => (int) ($paymentsKpi->collected_month_cents ?? 0),
                'collected_prev_month_cents' => (int) ($paymentsKpi->collected_prev_month_cents ?? 0),
                'pending_collection_cents' => $pendingCents,
                'overdue_cents' => $overdueCents,
                'delinquency_pct' => $delinquencyPct,
                'pending_review_count' => (int) ($paymentsKpi->pending_review_count ?? 0),
                'reconciled_today_cents' => (int) ($paymentsKpi->reconciled_today_cents ?? 0),
                'month_payments_count' => (int) ($paymentsKpi->month_payments_count ?? 0),
                'auto_reconciled_month_count' => (int) ($paymentsKpi->auto_reconciled_month_count ?? 0),
                'overdue_count' => (int) ($debtsKpi->overdue_count ?? 0),
            ],
            'todayAttention' => $todayAttention,
            'onboarding' => $onboarding,
            'aging' => $aging,
            'topDelinquents' => $topDelinquents,
            'dailySeries' => $dailySeries,
            'recentPayments' => $recentPayments,
            'accounts' => $accounts,
            'devices' => $devices,
        ]);
    }

    private function aggregateDailyPayments(CarbonImmutable $startOf14Days, string $tz): array
    {
        if (DB::getDriverName() === 'pgsql') {
            $rows = ReceivedPayment::query()
                ->selectRaw(
                    "to_char(payment_date at time zone 'America/Lima', 'YYYY-MM-DD') as day,
                    coalesce(sum(amount_cents), 0) as amount_cents,
                    count(*) as count"
                )
                ->whereIn('status', [PaymentStatus::AutoReconciled, PaymentStatus::Assigned])
                ->where('payment_date', '>=', $startOf14Days)
                ->groupBy('day')
                ->get();

            $result = [];
            foreach ($rows as $row) {
                $result[(string) $row->day] = [
                    'amount_cents' => (int) $row->amount_cents,
                    'count' => (int) $row->count,
                ];
            }

            return $result;
        }

        $result = [];
        ReceivedPayment::query()
            ->whereIn('status', [PaymentStatus::AutoReconciled, PaymentStatus::Assigned])
            ->where('payment_date', '>=', $startOf14Days)
            ->select(['amount_cents', 'payment_date'])
            ->cursor()
            ->each(function (ReceivedPayment $payment) use (&$result, $tz): void {
                $dayKey = $payment->payment_date->setTimezone($tz)->format('Y-m-d');
                if (! isset($result[$dayKey])) {
                    $result[$dayKey] = ['amount_cents' => 0, 'count' => 0];
                }
                $result[$dayKey]['amount_cents'] += (int) ($payment->amount_cents ?? 0);
                $result[$dayKey]['count']++;
            });

        return $result;
    }
}

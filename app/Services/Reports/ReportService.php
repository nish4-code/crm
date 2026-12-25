<?php

namespace App\Services\Reports;

use App\Enums\DebtStatus;
use App\Enums\PaymentStatus;
use App\Models\AuditEvent;
use App\Models\Debt;
use App\Models\ReceivedPayment;
use App\Models\ReceivingAccount;
use App\Models\Subscription;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class ReportService
{
    public function buildData(
        string $from,
        string $to,
        ?string $accountId = null,
        ?string $paymentStatus = null,
    ): array {
        $tz = 'America/Lima';
        $start = CarbonImmutable::parse($from, $tz)->startOfDay();
        $end = CarbonImmutable::parse($to, $tz)->endOfDay();
        $today = CarbonImmutable::now($tz)->startOfDay();
        $todayDate = $today->format('Y-m-d');

        $summary = $this->computeSummary($start, $end, $todayDate, $accountId, $paymentStatus);
        $accounts = ReceivingAccount::query()
            ->orderBy('name')
            ->get(['id', 'name', 'provider']);
        $byAccount = $this->computeByAccount($start, $end, $accountId, $paymentStatus, $accounts);

        $paymentsPaginator = $this->basePaymentsQuery($start, $end, $accountId, $paymentStatus)
            ->with(['receivingAccount:id,name,provider', 'debt.client:id,full_name,document_number'])
            ->orderByDesc('payment_date')
            ->orderByDesc('id')
            ->paginate(25, ['*'], 'payments_page')
            ->withQueryString()
            ->through(fn (ReceivedPayment $payment): array => [
                'id' => $payment->id,
                'payment_date' => $payment->payment_date->setTimezone($tz)->format('Y-m-d H:i'),
                'payer_raw' => $payment->payer_raw ?? 'Sin identificar',
                'client_name' => $payment->debt?->client?->full_name ?? '-',
                'client_document' => $payment->debt?->client?->document_number ?? '-',
                'concept' => $payment->debt?->concept ?? '-',
                'provider' => $payment->provider,
                'account_name' => $payment->receivingAccount?->name ?? 'Sin cuenta',
                'amount_cents' => (int) ($payment->amount_cents ?? 0),
                'status' => $payment->status->value,
                'review_reason' => $payment->review_reason?->value ?? '-',
            ]);

        $debtsPaginator = $this->baseDebtsQuery($start, $end)
            ->with('client:id,full_name,document_number,phone')
            ->orderBy('due_date')
            ->orderByDesc('id')
            ->paginate(25, ['*'], 'debts_page')
            ->withQueryString()
            ->through(function (Debt $debt) use ($today): array {
                $isOpen = in_array($debt->status, [DebtStatus::Pending, DebtStatus::UnderReview], true);
                $daysOverdue = $isOpen && $debt->due_date->lt($today)
                    ? (int) $debt->due_date->diffInDays($today)
                    : 0;

                return [
                    'id' => $debt->id,
                    'client_name' => $debt->client?->full_name ?? 'Sin cliente',
                    'client_document' => $debt->client?->document_number ?? '-',
                    'client_phone' => $debt->client?->phone ?? '-',
                    'concept' => $debt->concept,
                    'due_date' => $debt->due_date->format('Y-m-d'),
                    'days_overdue' => $daysOverdue,
                    'status' => $debt->status->value,
                    'amount_cents' => (int) $debt->amount_cents,
                ];
            });

        return [
            'filters' => [
                'from' => $start->format('Y-m-d'),
                'to' => $end->format('Y-m-d'),
                'account_id' => $accountId,
                'payment_status' => $paymentStatus ?? 'all',
            ],
            'summary' => $summary,
            'byAccount' => $byAccount,
            'accounts' => $accounts,
            'payments' => $paymentsPaginator,
            'debts' => $debtsPaginator,
            'dailyClosing' => $this->buildDailyClosing($end->format('Y-m-d')),
            'aging' => $this->buildAgingReport(),
            'forecast30d' => $this->buildCashflowForecast30d(),
        ];
    }

    public function buildAgingReport(): array
    {
        $today = CarbonImmutable::now('America/Lima')->startOfDay();
        $openStates = [DebtStatus::Pending->value, DebtStatus::PartiallyPaid->value, DebtStatus::UnderReview->value];

        $buckets = [
            'current' => ['key' => 'current', 'label' => 'Al día', 'count' => 0, 'total_cents' => 0],
            'd1_30' => ['key' => 'd1_30', 'label' => '1 a 30 días', 'count' => 0, 'total_cents' => 0],
            'd31_60' => ['key' => 'd31_60', 'label' => '31 a 60 días', 'count' => 0, 'total_cents' => 0],
            'd61_90' => ['key' => 'd61_90', 'label' => '61 a 90 días', 'count' => 0, 'total_cents' => 0],
            'd90_plus' => ['key' => 'd90_plus', 'label' => 'Más de 90 días', 'count' => 0, 'total_cents' => 0],
        ];

        $debts = Debt::query()
            ->whereIn('status', $openStates)
            ->get(['due_date', 'amount_cents', 'pending_balance_cents']);

        foreach ($debts as $debt) {
            $balance = $debt->pending_balance_cents > 0 ? $debt->pending_balance_cents : $debt->amount_cents;
            $days = $debt->due_date->lt($today) ? (int) $debt->due_date->diffInDays($today) : 0;

            $key = match (true) {
                $days === 0 => 'current',
                $days <= 30 => 'd1_30',
                $days <= 60 => 'd31_60',
                $days <= 90 => 'd61_90',
                default => 'd90_plus',
            };

            $buckets[$key]['count']++;
            $buckets[$key]['total_cents'] += $balance;
        }

        $totalCents = array_sum(array_column($buckets, 'total_cents'));

        return [
            'total_cents' => (int) $totalCents,
            'buckets' => array_values($buckets),
        ];
    }

    public function buildCashflowForecast30d(): array
    {
        $today = CarbonImmutable::now('America/Lima')->startOfDay();
        $horizon = $today->addDays(30);
        $openStates = [DebtStatus::Pending->value, DebtStatus::PartiallyPaid->value];

        $installmentsCents = (int) Debt::query()
            ->whereIn('status', $openStates)
            ->whereBetween('due_date', [$today->toDateString(), $horizon->toDateString()])
            ->sum('pending_balance_cents');

        $installmentsCount = Debt::query()
            ->whereIn('status', $openStates)
            ->whereBetween('due_date', [$today->toDateString(), $horizon->toDateString()])
            ->count();

        $subscriptions = Subscription::query()
            ->with('plan:id,amount_cents')
            ->where('status', 'active')
            ->whereBetween('next_due_date', [$today->toDateString(), $horizon->toDateString()])
            ->get();

        $recurringCents = 0;
        foreach ($subscriptions as $sub) {
            $recurringCents += (int) ($sub->custom_amount_cents ?? $sub->plan?->amount_cents ?? 0);
        }

        return [
            'from' => $today->format('Y-m-d'),
            'to' => $horizon->format('Y-m-d'),
            'upcoming_debts_cents' => $installmentsCents,
            'upcoming_debts_count' => $installmentsCount,
            'upcoming_subscriptions_cents' => $recurringCents,
            'upcoming_subscriptions_count' => $subscriptions->count(),
            'projected_total_cents' => $installmentsCents + $recurringCents,
        ];
    }

    public function buildDailyClosing(string $date): array
    {
        $tz = 'America/Lima';
        $start = CarbonImmutable::parse($date, $tz)->startOfDay();
        $end = $start->endOfDay();

        $byChannel = ReceivedPayment::query()
            ->whereIn('status', [PaymentStatus::AutoReconciled, PaymentStatus::Assigned])
            ->whereBetween('payment_date', [$start, $end])
            ->selectRaw('provider, count(*) as quantity, coalesce(sum(amount_cents), 0) as total_cents')
            ->groupBy('provider')
            ->get()
            ->map(fn ($row): array => [
                'channel' => ucfirst((string) $row->provider),
                'source' => 'Conciliación digital',
                'quantity' => (int) $row->quantity,
                'total_cents' => (int) $row->total_cents,
            ])
            ->all();

        $rawManuals = AuditEvent::query()
            ->where('event', 'debt.manual_payment')
            ->whereBetween('created_at', [$start, $end])
            ->get(['metadata']);

        $manualBuckets = [];
        foreach ($rawManuals as $ev) {
            $method = (string) ($ev->metadata['method'] ?? 'cash');
            $amount = (int) ($ev->metadata['amount_cents'] ?? 0);
            if (! isset($manualBuckets[$method])) {
                $manualBuckets[$method] = ['quantity' => 0, 'total_cents' => 0];
            }
            $manualBuckets[$method]['quantity']++;
            $manualBuckets[$method]['total_cents'] += $amount;
        }

        $methodLabels = [
            'cash' => 'Efectivo en caja',
            'transfer' => 'Transferencia manual',
            'yape_manual' => 'Yape manual',
            'plin_manual' => 'Plin manual',
            'credit_balance' => 'Saldo a favor aplicado',
        ];

        $byManual = [];
        foreach ($manualBuckets as $method => $stats) {
            $byManual[] = [
                'channel' => $methodLabels[$method] ?? ucfirst($method),
                'source' => 'Caja manual',
                'quantity' => $stats['quantity'],
                'total_cents' => $stats['total_cents'],
            ];
        }

        $lines = array_merge($byChannel, $byManual);
        $dayTotalCents = array_sum(array_column($lines, 'total_cents'));
        $totalOperations = array_sum(array_column($lines, 'quantity'));

        return [
            'date' => $start->format('Y-m-d'),
            'total_cents' => (int) $dayTotalCents,
            'operations_count' => (int) $totalOperations,
            'lines' => $lines,
        ];
    }

    public function exportDailyClosingExcel(string $date): StreamedResponse
    {
        $closing = $this->buildDailyClosing($date);
        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Cierre diario');
        $sheet->fromArray([
            ['Kobra - Cierre de caja diario'],
            ['Fecha', $closing['date']],
            ['Total recaudado', MoneyParser::formatCents($closing['total_cents'])],
            ['Operaciones', $closing['operations_count']],
            [''],
            ['Canal / Método', 'Origen', 'Operaciones', 'Total (S/)'],
        ], null, 'A1');

        $row = 7;
        foreach ($closing['lines'] as $line) {
            $sheet->fromArray([
                $line['channel'],
                $line['source'],
                $line['quantity'],
                $this->centsToDecimalString($line['total_cents']),
            ], null, 'A'.$row);
            $row++;
        }

        $this->styleHeaderRow($sheet, 'A6:D6');
        $this->autoSizeColumns($sheet, ['A', 'B', 'C', 'D']);

        return $this->streamSpreadsheet($spreadsheet, 'cierre-caja-'.$closing['date'].'.xlsx');
    }

    public function exportCollectionsExcel(
        string $from,
        string $to,
        ?string $accountId = null,
        ?string $paymentStatus = null,
    ): StreamedResponse {
        $tz = 'America/Lima';
        $start = CarbonImmutable::parse($from, $tz)->startOfDay();
        $end = CarbonImmutable::parse($to, $tz)->endOfDay();
        $todayDate = CarbonImmutable::now($tz)->startOfDay()->format('Y-m-d');

        $summary = $this->computeSummary($start, $end, $todayDate, $accountId, $paymentStatus);
        $accounts = ReceivingAccount::query()->orderBy('name')->get(['id', 'name', 'provider']);
        $byAccount = $this->computeByAccount($start, $end, $accountId, $paymentStatus, $accounts);

        $spreadsheet = new Spreadsheet;
        $summarySheet = $spreadsheet->getActiveSheet();
        $summarySheet->setTitle('Resumen');
        $summarySheet->fromArray([
            ['Reporte de cobranzas'],
            ['Periodo', $start->format('Y-m-d').' al '.$end->format('Y-m-d')],
            [''],
            ['Indicador', 'Valor'],
            ['Total cobrado', MoneyParser::formatCents($summary['collected_cents'])],
            ['Pagos conciliados', $summary['reconciled_payments_count']],
            ['Conciliación automática', $summary['auto_payments_count']],
            ['Conciliación manual', $summary['manual_payments_count']],
            ['En revisión', MoneyParser::formatCents($summary['in_review_cents'])],
            ['Ignorados', MoneyParser::formatCents($summary['ignored_cents'])],
            [''],
            ['Cuenta receptora', 'Proveedor', 'Cantidad', 'Total cobrado'],
        ], null, 'A1');

        $rowIndex = 13;
        foreach ($byAccount as $account) {
            $summarySheet->fromArray([
                $account['name'],
                ucfirst($account['provider']),
                $account['quantity'],
                MoneyParser::formatCents($account['collected_cents']),
            ], null, 'A'.$rowIndex);
            $rowIndex++;
        }

        $this->styleHeaderRow($summarySheet, 'A4:B4');
        $this->styleHeaderRow($summarySheet, 'A12:D12');
        $this->autoSizeColumns($summarySheet, ['A', 'B', 'C', 'D']);

        $detailSheet = $spreadsheet->createSheet();
        $detailSheet->setTitle('Cobranzas');
        $detailSheet->fromArray([
            'Fecha y hora',
            'Pagador',
            'Cliente',
            'DNI / RUC',
            'Concepto',
            'Proveedor',
            'Cuenta receptora',
            'Estado',
            'Motivo',
            'Monto (S/)',
        ], null, 'A1');

        $detailRow = 2;
        $this->basePaymentsQuery($start, $end, $accountId, $paymentStatus)
            ->with(['receivingAccount:id,name,provider', 'debt.client:id,full_name,document_number'])
            ->orderByDesc('payment_date')
            ->orderByDesc('id')
            ->chunk(500, function ($chunk) use ($detailSheet, &$detailRow, $tz): void {
                foreach ($chunk as $payment) {
                    $detailSheet->fromArray([
                        $payment->payment_date->setTimezone($tz)->format('Y-m-d H:i'),
                        $payment->payer_raw ?? 'Sin identificar',
                        $payment->debt?->client?->full_name ?? '-',
                        $payment->debt?->client?->document_number ?? '-',
                        $payment->debt?->concept ?? '-',
                        ucfirst($payment->provider),
                        $payment->receivingAccount?->name ?? 'Sin cuenta',
                        $this->formatPaymentStatus($payment->status->value),
                        $payment->review_reason?->value ?? '-',
                        $this->centsToDecimalString((int) ($payment->amount_cents ?? 0)),
                    ], null, 'A'.$detailRow);
                    $detailRow++;
                }
            });

        $this->styleHeaderRow($detailSheet, 'A1:J1');
        $this->autoSizeColumns($detailSheet, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);

        $filename = 'reporte-cobranzas-'.$start->format('Y-m-d').'-a-'.$end->format('Y-m-d').'.xlsx';

        return $this->streamSpreadsheet($spreadsheet, $filename);
    }

    public function exportDebtsExcel(string $from, string $to): StreamedResponse
    {
        $tz = 'America/Lima';
        $start = CarbonImmutable::parse($from, $tz)->startOfDay();
        $end = CarbonImmutable::parse($to, $tz)->endOfDay();
        $today = CarbonImmutable::now($tz)->startOfDay();

        $summary = $this->computeSummary($start, $end, $today->format('Y-m-d'));

        $spreadsheet = new Spreadsheet;
        $summarySheet = $spreadsheet->getActiveSheet();
        $summarySheet->setTitle('Resumen');
        $summarySheet->fromArray([
            ['Reporte de deudas y morosidad'],
            ['Periodo de vencimiento', $start->format('Y-m-d').' al '.$end->format('Y-m-d')],
            [''],
            ['Indicador', 'Valor'],
            ['Total pendiente', MoneyParser::formatCents($summary['pending_cents'])],
            ['Total vencido', MoneyParser::formatCents($summary['overdue_cents'])],
            ['Cuotas totales', $summary['debts_total_count']],
            ['Cuotas pendientes', $summary['debts_pending_count']],
            ['Cuotas vencidas', $summary['debts_overdue_count']],
            ['Tasa de recaudación', $summary['collection_rate'].'%'],
        ], null, 'A1');

        $this->styleHeaderRow($summarySheet, 'A4:B4');
        $this->autoSizeColumns($summarySheet, ['A', 'B']);

        $detailSheet = $spreadsheet->createSheet();
        $detailSheet->setTitle('Deudas');
        $detailSheet->fromArray([
            'Cliente',
            'DNI / RUC',
            'Teléfono',
            'Concepto',
            'Vencimiento',
            'Días de atraso',
            'Estado',
            'Monto (S/)',
        ], null, 'A1');

        $detailRow = 2;
        $this->baseDebtsQuery($start, $end)
            ->with('client:id,full_name,document_number,phone')
            ->orderBy('due_date')
            ->orderByDesc('id')
            ->chunk(500, function ($chunk) use ($detailSheet, &$detailRow, $today): void {
                foreach ($chunk as $debt) {
                    $isOpen = in_array($debt->status, [DebtStatus::Pending, DebtStatus::UnderReview], true);
                    $daysOverdue = $isOpen && $debt->due_date->lt($today)
                        ? (int) $debt->due_date->diffInDays($today)
                        : 0;

                    $detailSheet->fromArray([
                        $debt->client?->full_name ?? 'Sin cliente',
                        $debt->client?->document_number ?? '-',
                        $debt->client?->phone ?? '-',
                        $debt->concept,
                        $debt->due_date->format('Y-m-d'),
                        $daysOverdue,
                        $this->formatDebtStatus($debt->status->value, $daysOverdue),
                        $this->centsToDecimalString((int) $debt->amount_cents),
                    ], null, 'A'.$detailRow);
                    $detailRow++;
                }
            });

        $this->styleHeaderRow($detailSheet, 'A1:H1');
        $this->autoSizeColumns($detailSheet, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);

        $filename = 'reporte-deudas-'.$start->format('Y-m-d').'-a-'.$end->format('Y-m-d').'.xlsx';

        return $this->streamSpreadsheet($spreadsheet, $filename);
    }

    private function basePaymentsQuery(
        CarbonImmutable $start,
        CarbonImmutable $end,
        ?string $accountId = null,
        ?string $paymentStatus = null,
    ): Builder {
        return ReceivedPayment::query()
            ->whereBetween('payment_date', [$start, $end])
            ->when($accountId !== null, fn (Builder $query) => $query->where('receiving_account_id', $accountId))
            ->when(
                $paymentStatus !== null && $paymentStatus !== '' && $paymentStatus !== 'all',
                fn (Builder $query) => $query->where('status', $paymentStatus)
            );
    }

    private function baseDebtsQuery(CarbonImmutable $start, CarbonImmutable $end): Builder
    {
        return Debt::query()
            ->whereBetween('due_date', [$start->format('Y-m-d'), $end->format('Y-m-d')]);
    }

    private function computeSummary(
        CarbonImmutable $start,
        CarbonImmutable $end,
        string $todayDate,
        ?string $accountId = null,
        ?string $paymentStatus = null,
    ): array {
        $auto = PaymentStatus::AutoReconciled->value;
        $assigned = PaymentStatus::Assigned->value;
        $inReview = PaymentStatus::InReview->value;
        $ignored = PaymentStatus::Ignored->value;

        $paymentsAgg = $this->basePaymentsQuery($start, $end, $accountId, $paymentStatus)
            ->selectRaw(
                'count(*) as payments_total_count,
                coalesce(sum(case when status in (?, ?) then amount_cents else 0 end), 0) as collected_cents,
                coalesce(sum(case when status = ? then amount_cents else 0 end), 0) as in_review_cents,
                coalesce(sum(case when status = ? then amount_cents else 0 end), 0) as ignored_cents,
                sum(case when status in (?, ?) then 1 else 0 end) as reconciled_payments_count,
                sum(case when status = ? then 1 else 0 end) as auto_payments_count,
                sum(case when status = ? then 1 else 0 end) as manual_payments_count,
                sum(case when status = ? then 1 else 0 end) as review_payments_count',
                [$auto, $assigned, $inReview, $ignored, $auto, $assigned, $auto, $assigned, $inReview]
            )
            ->first();

        $pending = DebtStatus::Pending->value;
        $underReview = DebtStatus::UnderReview->value;
        $paid = DebtStatus::Paid->value;

        $debtsAgg = $this->baseDebtsQuery($start, $end)
            ->selectRaw(
                'count(*) as debts_total_count,
                coalesce(sum(amount_cents), 0) as debts_total_cents,
                coalesce(sum(case when status = ? then amount_cents else 0 end), 0) as debts_paid_cents,
                coalesce(sum(case when status in (?, ?) then amount_cents else 0 end), 0) as pending_cents,
                coalesce(sum(case when status in (?, ?) and due_date < ? then amount_cents else 0 end), 0) as overdue_cents,
                sum(case when status in (?, ?) then 1 else 0 end) as debts_pending_count,
                sum(case when status in (?, ?) and due_date < ? then 1 else 0 end) as debts_overdue_count',
                [
                    $paid,
                    $pending, $underReview,
                    $pending, $underReview, $todayDate,
                    $pending, $underReview,
                    $pending, $underReview, $todayDate,
                ]
            )
            ->first();

        $debtsTotalCents = (int) ($debtsAgg->debts_total_cents ?? 0);
        $debtsPaidCents = (int) ($debtsAgg->debts_paid_cents ?? 0);
        $collectionRate = $debtsTotalCents > 0
            ? (int) round(($debtsPaidCents / $debtsTotalCents) * 100)
            : 0;

        return [
            'collected_cents' => (int) ($paymentsAgg->collected_cents ?? 0),
            'in_review_cents' => (int) ($paymentsAgg->in_review_cents ?? 0),
            'ignored_cents' => (int) ($paymentsAgg->ignored_cents ?? 0),
            'pending_cents' => (int) ($debtsAgg->pending_cents ?? 0),
            'overdue_cents' => (int) ($debtsAgg->overdue_cents ?? 0),
            'payments_total_count' => (int) ($paymentsAgg->payments_total_count ?? 0),
            'reconciled_payments_count' => (int) ($paymentsAgg->reconciled_payments_count ?? 0),
            'auto_payments_count' => (int) ($paymentsAgg->auto_payments_count ?? 0),
            'manual_payments_count' => (int) ($paymentsAgg->manual_payments_count ?? 0),
            'review_payments_count' => (int) ($paymentsAgg->review_payments_count ?? 0),
            'debts_total_count' => (int) ($debtsAgg->debts_total_count ?? 0),
            'debts_pending_count' => (int) ($debtsAgg->debts_pending_count ?? 0),
            'debts_overdue_count' => (int) ($debtsAgg->debts_overdue_count ?? 0),
            'collection_rate' => $collectionRate,
        ];
    }

    private function computeByAccount(
        CarbonImmutable $start,
        CarbonImmutable $end,
        ?string $accountId,
        ?string $paymentStatus,
        $accounts,
    ): array {
        $stats = $this->basePaymentsQuery($start, $end, $accountId, $paymentStatus)
            ->whereIn('status', [PaymentStatus::AutoReconciled, PaymentStatus::Assigned])
            ->selectRaw('receiving_account_id, coalesce(sum(amount_cents), 0) as collected_cents, count(*) as quantity')
            ->groupBy('receiving_account_id')
            ->get()
            ->keyBy('receiving_account_id');

        return $accounts->map(function (ReceivingAccount $account) use ($stats): array {
            $row = $stats->get($account->id);

            return [
                'id' => $account->id,
                'name' => $account->name,
                'provider' => $account->provider,
                'collected_cents' => (int) ($row->collected_cents ?? 0),
                'quantity' => (int) ($row->quantity ?? 0),
            ];
        })->values()->all();
    }

    private function streamSpreadsheet(Spreadsheet $spreadsheet, string $filename): StreamedResponse
    {
        return response()->streamDownload(function () use ($spreadsheet): void {
            $writer = new Xlsx($spreadsheet);
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }

    private function styleHeaderRow($sheet, string $range): void
    {
        $sheet->getStyle($range)->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => '18181B'],
            ],
        ]);
    }

    private function autoSizeColumns($sheet, array $columns): void
    {
        foreach ($columns as $column) {
            $sheet->getColumnDimension($column)->setAutoSize(true);
        }
    }

    private function centsToDecimalString(int $cents): string
    {
        $negative = $cents < 0;
        $absolute = abs($cents);
        $integerPart = intdiv($absolute, 100);
        $decimalPart = str_pad((string) ($absolute % 100), 2, '0', STR_PAD_LEFT);

        return ($negative ? '-' : '').$integerPart.'.'.$decimalPart;
    }

    private function formatPaymentStatus(string $status): string
    {
        return match ($status) {
            'auto_reconciled' => 'Auto conciliado',
            'assigned' => 'Asignado',
            'ignored' => 'Ignorado',
            default => 'En revisión',
        };
    }

    private function formatDebtStatus(string $status, int $daysOverdue): string
    {
        if ($status === 'paid') {
            return 'Pagada';
        }
        if ($status === 'under_review') {
            return 'En verificación';
        }
        if ($daysOverdue > 0) {
            return 'Vencida';
        }

        return 'Pendiente';
    }
}

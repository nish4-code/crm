<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Services\Reports\ReportService;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    public function __construct(
        private readonly ReportService $reportService,
    ) {}

    public function index(Request $request): Response
    {
        $now = CarbonImmutable::now('America/Lima');
        $from = $request->string('from')->toString() ?: $now->startOfMonth()->format('Y-m-d');
        $to = $request->string('to')->toString() ?: $now->format('Y-m-d');
        $accountId = $request->filled('account_id') && $request->string('account_id')->toString() !== 'all'
            ? $request->string('account_id')->toString()
            : null;
        $paymentStatus = $request->string('payment_status')->toString() ?: 'all';

        $data = $this->reportService->buildData($from, $to, $accountId, $paymentStatus);

        return Inertia::render('Reports/Index', $data);
    }

    public function exportCollections(Request $request): StreamedResponse
    {
        $now = CarbonImmutable::now('America/Lima');
        $from = $request->string('from')->toString() ?: $now->startOfMonth()->format('Y-m-d');
        $to = $request->string('to')->toString() ?: $now->format('Y-m-d');
        $accountId = $request->filled('account_id') && $request->string('account_id')->toString() !== 'all'
            ? $request->string('account_id')->toString()
            : null;
        $paymentStatus = $request->string('payment_status')->toString() ?: 'all';

        return $this->reportService->exportCollectionsExcel($from, $to, $accountId, $paymentStatus);
    }

    public function exportDebts(Request $request): StreamedResponse
    {
        $now = CarbonImmutable::now('America/Lima');
        $from = $request->string('from')->toString() ?: $now->startOfMonth()->format('Y-m-d');
        $to = $request->string('to')->toString() ?: $now->format('Y-m-d');

        return $this->reportService->exportDebtsExcel($from, $to);
    }

    public function exportDailyClosing(Request $request): StreamedResponse
    {
        $now = CarbonImmutable::now('America/Lima');
        $date = $request->string('date')->toString() ?: $now->format('Y-m-d');

        return $this->reportService->exportDailyClosingExcel($date);
    }
}

<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Services\Reports\ReportService;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReporteController extends Controller
{
    public function __construct(
        private readonly ReportService $reportService,
    ) {}

    public function index(Request $request): Response
    {
        $now = CarbonImmutable::now('America/Lima');
        $desde = $request->string('desde')->toString() ?: $now->startOfMonth()->format('Y-m-d');
        $hasta = $request->string('hasta')->toString() ?: $now->format('Y-m-d');
        $cuentaId = $request->filled('cuenta_id') && $request->string('cuenta_id')->toString() !== 'todas'
            ? $request->string('cuenta_id')->toString()
            : null;
        $estadoPago = $request->string('estado_pago')->toString() ?: 'todos';

        $data = $this->reportService->buildData($desde, $hasta, $cuentaId, $estadoPago);

        return Inertia::render('Reportes/Index', $data);
    }

    public function exportCobranzas(Request $request): StreamedResponse
    {
        $now = CarbonImmutable::now('America/Lima');
        $desde = $request->string('desde')->toString() ?: $now->startOfMonth()->format('Y-m-d');
        $hasta = $request->string('hasta')->toString() ?: $now->format('Y-m-d');
        $cuentaId = $request->filled('cuenta_id') && $request->string('cuenta_id')->toString() !== 'todas'
            ? $request->string('cuenta_id')->toString()
            : null;
        $estadoPago = $request->string('estado_pago')->toString() ?: 'todos';

        return $this->reportService->exportCobranzasExcel($desde, $hasta, $cuentaId, $estadoPago);
    }

    public function exportDeudas(Request $request): StreamedResponse
    {
        $now = CarbonImmutable::now('America/Lima');
        $desde = $request->string('desde')->toString() ?: $now->startOfMonth()->format('Y-m-d');
        $hasta = $request->string('hasta')->toString() ?: $now->format('Y-m-d');

        return $this->reportService->exportDeudasExcel($desde, $hasta);
    }

    public function exportCierreDiario(Request $request): StreamedResponse
    {
        $now = CarbonImmutable::now('America/Lima');
        $fecha = $request->string('fecha')->toString() ?: $now->format('Y-m-d');

        return $this->reportService->exportCierreDiarioExcel($fecha);
    }
}

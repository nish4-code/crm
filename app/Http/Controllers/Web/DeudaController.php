<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Http\Controllers\Controller;
use App\Http\Requests\Web\StoreDeudaRequest;
use App\Models\Cliente;
use App\Models\Deuda;
use App\Services\Imports\ExcelImportService;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DeudaController extends Controller
{
    public function __construct(
        private readonly ExcelImportService $excelImportService,
    ) {}
    public function index(Request $request): Response
    {
        $estado = $request->string('estado')->toString() ?: 'todas';
        $today = CarbonImmutable::now('America/Lima')->format('Y-m-d');

        $query = Deuda::query()->with('cliente:id,nombre_completo,documento');

        if ($estado === 'pendientes') {
            $query->where('estado', DeudaEstado::Pendiente);
        } elseif ($estado === 'en_verificacion') {
            $query->where('estado', DeudaEstado::EnVerificacion);
        } elseif ($estado === 'pagadas') {
            $query->where('estado', DeudaEstado::Pagada);
        } elseif ($estado === 'vencidas') {
            $query->whereIn('estado', [DeudaEstado::Pendiente, DeudaEstado::EnVerificacion])
                ->whereDate('vencimiento', '<', $today);
        }

        $deudas = $query
            ->orderBy('vencimiento')
            ->orderByDesc('id')
            ->get()
            ->map(fn (Deuda $deuda): array => [
                'id' => $deuda->id,
                'concepto' => $deuda->concepto,
                'monto_cents' => $deuda->monto_cents,
                'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                'vencida' => in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::EnVerificacion], true)
                    && $deuda->vencimiento->format('Y-m-d') < $today,
                'estado' => $deuda->estado->value,
                'pagada_at' => $deuda->pagada_at?->setTimezone('America/Lima')->toIso8601String(),
                'cliente_id' => $deuda->cliente_id,
                'cliente_nombre' => $deuda->cliente?->nombre_completo ?? 'Sin cliente',
                'cliente_documento' => $deuda->cliente?->documento,
            ]);

        $clientes = Cliente::query()
            ->where('activo', true)
            ->orderBy('nombre_completo')
            ->get(['id', 'nombre_completo', 'documento']);

        $allDeudas = Deuda::query()->get(['monto_cents', 'estado', 'vencimiento']);
        $resumen = [
            'pendiente_cents' => (int) $allDeudas
                ->filter(fn (Deuda $d): bool => in_array($d->estado, [DeudaEstado::Pendiente, DeudaEstado::EnVerificacion], true))
                ->sum('monto_cents'),
            'vencido_cents' => (int) $allDeudas
                ->filter(
                    fn (Deuda $d): bool => in_array($d->estado, [DeudaEstado::Pendiente, DeudaEstado::EnVerificacion], true)
                        && $d->vencimiento->format('Y-m-d') < $today
                )
                ->sum('monto_cents'),
            'pagado_cents' => (int) $allDeudas
                ->filter(fn (Deuda $d): bool => $d->estado === DeudaEstado::Pagada)
                ->sum('monto_cents'),
            'filtrado_cents' => (int) $deudas->sum('monto_cents'),
            'filtrado_count' => $deudas->count(),
        ];

        return Inertia::render('Deudas/Index', [
            'deudas' => $deudas,
            'clientes' => $clientes,
            'resumen' => $resumen,
            'filters' => [
                'estado' => $estado,
            ],
        ]);
    }

    public function store(StoreDeudaRequest $request): RedirectResponse
    {
        $validated = $request->validated();
        $cliente = Cliente::query()->findOrFail((int) $validated['cliente_id']);
        $montoCents = MoneyParser::solesToCents($validated['monto_soles']);

        if ($montoCents <= 0) {
            return back()->withErrors(['monto_soles' => 'El monto debe ser mayor a cero.']);
        }

        Deuda::query()->create([
            'empresa_id' => $cliente->empresa_id,
            'cliente_id' => $cliente->id,
            'concepto' => $validated['concepto'],
            'monto_cents' => $montoCents,
            'vencimiento' => $validated['vencimiento'],
            'estado' => DeudaEstado::Pendiente,
        ]);

        return back()->with('success', 'Deuda registrada correctamente.');
    }

    public function downloadTemplate(): StreamedResponse
    {
        return $this->excelImportService->generateDeudasTemplate();
    }

    public function import(Request $request): RedirectResponse
    {
        $request->validate([
            'archivo' => ['required', 'file', 'mimes:xlsx,xls,csv,txt', 'max:5120'],
            'crear_clientes_faltantes' => ['sometimes', 'boolean'],
        ]);

        $summary = $this->excelImportService->importDeudas(
            file: $request->file('archivo'),
            empresaId: (int) $request->user()->empresa_id,
            crearClientesFaltantes: $request->boolean('crear_clientes_faltantes', true),
        );

        $totalFormatted = MoneyParser::formatCents($summary['monto_total_cents']);
        $message = "Importacion completada: {$summary['creadas']} deudas cargadas por {$totalFormatted}.";

        return back()
            ->with('success', $message)
            ->with('import_summary', $summary);
    }
}

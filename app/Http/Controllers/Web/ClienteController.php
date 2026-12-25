<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Http\Controllers\Controller;
use App\Http\Requests\Web\StoreClienteRequest;
use App\Models\Cliente;
use App\Models\ClienteAlias;
use App\Models\Deuda;
use App\Services\Imports\ExcelImportService;
use App\Services\Reconciliation\AliasNormalizer;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ClienteController extends Controller
{
    public function __construct(
        private readonly AliasNormalizer $normalizer,
        private readonly ExcelImportService $excelImportService,
    ) {}

    public function index(Request $request): Response
    {
        $search = trim($request->string('q')->toString());
        $normalizedSearch = $this->normalizer->normalize($search);

        $clientes = Cliente::query()
            ->with([
                'aliases:id,cliente_id,alias_original,alias_normalizado,origen',
                'deudas' => fn ($query) => $query->orderByDesc('vencimiento')->limit(20),
            ])
            ->when($search !== '', function ($query) use ($search, $normalizedSearch): void {
                $like = '%'.$search.'%';
                $normalizedLike = '%'.($normalizedSearch ?? strtolower($search)).'%';

                $query->where(function ($nested) use ($like, $normalizedLike): void {
                    $nested->where('nombre_completo', 'like', $like)
                        ->orWhere('documento', 'like', $like)
                        ->orWhereHas('aliases', function ($aliasQuery) use ($normalizedLike): void {
                            $aliasQuery->where('alias_normalizado', 'like', $normalizedLike);
                        });
                });
            })
            ->orderBy('nombre_completo')
            ->get()
            ->map(function (Cliente $cliente): array {
                $pendientes = $cliente->deudas->filter(
                    fn (Deuda $deuda): bool => in_array($deuda->estado, [DeudaEstado::Pendiente, DeudaEstado::EnVerificacion], true)
                );
                $pagadas = $cliente->deudas->filter(
                    fn (Deuda $deuda): bool => $deuda->estado === DeudaEstado::Pagada
                );

                return [
                    'id' => $cliente->id,
                    'nombre_completo' => $cliente->nombre_completo,
                    'documento' => $cliente->documento,
                    'telefono' => $cliente->telefono,
                    'notas' => $cliente->notas,
                    'activo' => $cliente->activo,
                    'aliases' => $cliente->aliases->map(fn (ClienteAlias $alias): array => [
                        'id' => $alias->id,
                        'alias_original' => $alias->alias_original,
                        'alias_normalizado' => $alias->alias_normalizado,
                        'origen' => $alias->origen,
                    ])->values(),
                    'pendientes_count' => $pendientes->count(),
                    'pendientes_cents' => (int) $pendientes->sum('monto_cents'),
                    'pagadas_count' => $pagadas->count(),
                    'pagadas_cents' => (int) $pagadas->sum('monto_cents'),
                    'deudas' => $cliente->deudas->map(fn (Deuda $deuda): array => [
                        'id' => $deuda->id,
                        'concepto' => $deuda->concepto,
                        'monto_cents' => $deuda->monto_cents,
                        'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                        'estado' => $deuda->estado->value,
                    ])->values(),
                ];
            });

        return Inertia::render('Clientes/Index', [
            'clientes' => $clientes,
            'filters' => [
                'q' => $search,
            ],
        ]);
    }

    public function store(StoreClienteRequest $request): RedirectResponse
    {
        Cliente::query()->create($request->validated());

        return back()->with('success', 'Cliente registrado correctamente.');
    }

    public function update(StoreClienteRequest $request, Cliente $cliente): RedirectResponse
    {
        $cliente->update($request->validated());

        return back()->with('success', 'Datos del cliente actualizados.');
    }

    public function storeAlias(Request $request, Cliente $cliente): RedirectResponse
    {
        $validated = $request->validate([
            'alias_original' => ['required', 'string', 'max:150'],
        ]);

        $normalizado = $this->normalizer->normalize($validated['alias_original']);

        if ($normalizado === null) {
            return back()->withErrors(['alias_original' => 'El alias ingresado no es valido.']);
        }

        ClienteAlias::query()->firstOrCreate(
            [
                'empresa_id' => $cliente->empresa_id,
                'cliente_id' => $cliente->id,
                'alias_normalizado' => $normalizado,
            ],
            [
                'alias_original' => trim($validated['alias_original']),
                'origen' => 'manual',
                'created_by' => $request->user()->id,
            ]
        );

        return back()->with('success', 'Alias agregado al cliente.');
    }

    public function destroyAlias(Cliente $cliente, ClienteAlias $alias): RedirectResponse
    {
        if ($alias->cliente_id !== $cliente->id) {
            abort(404);
        }

        $alias->delete();

        return back()->with('success', 'Alias eliminado.');
    }

    public function downloadTemplate(): StreamedResponse
    {
        return $this->excelImportService->generateClientesTemplate();
    }

    public function import(Request $request): RedirectResponse
    {
        $request->validate([
            'archivo' => ['required', 'file', 'mimes:xlsx,xls,csv,txt', 'max:5120'],
        ]);

        $summary = $this->excelImportService->importClientes(
            file: $request->file('archivo'),
            empresaId: (int) $request->user()->empresa_id,
            userId: (int) $request->user()->id,
        );

        $message = "Importacion completada: {$summary['creados']} nuevos, {$summary['actualizados']} actualizados.";

        return back()
            ->with('success', $message)
            ->with('import_summary', $summary);
    }
}

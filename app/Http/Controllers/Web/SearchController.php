<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Http\Controllers\Controller;
use App\Models\Cliente;
use App\Models\Deuda;
use App\Services\Reconciliation\AliasNormalizer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SearchController extends Controller
{
    public function __construct(
        private readonly AliasNormalizer $normalizer,
    ) {}

    public function clientes(Request $request): JsonResponse
    {
        $search = trim($request->string('q')->toString());
        $normalizedSearch = $this->normalizer->normalize($search);

        $clientes = Cliente::query()
            ->where('activo', true)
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
            ->limit(25)
            ->get(['id', 'nombre_completo', 'documento']);

        return response()->json(['data' => $clientes]);
    }

    public function deudasDisponibles(Request $request): JsonResponse
    {
        $search = trim($request->string('q')->toString());
        $montoCents = $request->filled('monto_cents') ? (int) $request->input('monto_cents') : null;

        $query = Deuda::query()
            ->with('cliente:id,nombre_completo,documento')
            ->whereIn('estado', [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada, DeudaEstado::EnVerificacion])
            ->when($search !== '', function ($builder) use ($search): void {
                $like = '%'.$search.'%';
                $builder->where(function ($nested) use ($like): void {
                    $nested->where('concepto', 'like', $like)
                        ->orWhereHas('cliente', function ($clienteQuery) use ($like): void {
                            $clienteQuery->where('nombre_completo', 'like', $like)
                                ->orWhere('documento', 'like', $like);
                        });
                });
            });

        if ($montoCents !== null) {
            $query->orderByRaw('case when monto_cents = ? then 0 else 1 end', [$montoCents]);
        }

        $deudas = $query
            ->orderBy('vencimiento')
            ->orderByDesc('id')
            ->limit(30)
            ->get()
            ->map(fn (Deuda $deuda): array => [
                'id' => $deuda->id,
                'concepto' => $deuda->concepto,
                'monto_cents' => $deuda->monto_cents,
                'saldo_pendiente_cents' => $deuda->saldo_pendiente_cents,
                'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                'estado' => $deuda->estado->value,
                'cliente_id' => $deuda->cliente_id,
                'cliente_nombre' => $deuda->cliente?->nombre_completo ?? 'Sin cliente',
                'cliente_documento' => $deuda->cliente?->documento,
            ]);

        return response()->json(['data' => $deudas]);
    }
}

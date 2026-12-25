<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\DeudaEstado;
use App\Http\Controllers\Controller;
use App\Models\Cliente;
use App\Models\Deuda;
use App\Models\PagoRecibido;
use App\Support\MoneyParser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicApiController extends Controller
{
    public function indexClientes(Request $request): JsonResponse
    {
        $clientes = Cliente::query()
            ->orderByDesc('id')
            ->paginate(50);

        return response()->json($clientes);
    }

    public function storeCliente(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'nombre_completo' => ['required', 'string', 'max:180'],
            'documento' => ['nullable', 'string', 'max:20'],
            'telefono' => ['nullable', 'string', 'max:20'],
            'notas' => ['nullable', 'string', 'max:1000'],
        ]);

        $cliente = Cliente::query()->create([
            ...$validated,
            'activo' => true,
        ]);

        return response()->json(['data' => $cliente], 201);
    }

    public function indexDeudas(Request $request): JsonResponse
    {
        $deudas = Deuda::query()
            ->with('cliente:id,nombre_completo,documento')
            ->when($request->filled('estado'), fn ($q) => $q->where('estado', $request->string('estado')->toString()))
            ->orderByDesc('id')
            ->paginate(50);

        return response()->json($deudas);
    }

    public function storeDeuda(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'cliente_id' => ['required', 'uuid'],
            'concepto' => ['required', 'string', 'max:180'],
            'monto_cents' => ['nullable', 'integer', 'min:1'],
            'monto_soles' => ['nullable', 'string'],
            'vencimiento' => ['required', 'date'],
        ]);

        $cliente = Cliente::query()->findOrFail((string) $validated['cliente_id']);
        $montoCents = isset($validated['monto_cents'])
            ? (int) $validated['monto_cents']
            : MoneyParser::solesToCents((string) ($validated['monto_soles'] ?? '0'));

        if ($montoCents <= 0) {
            return response()->json(['message' => 'Monto inválido.'], 422);
        }

        $deuda = Deuda::query()->create([
            'empresa_id' => $cliente->empresa_id,
            'cliente_id' => $cliente->id,
            'concepto' => $validated['concepto'],
            'monto_cents' => $montoCents,
            'monto_pagado_cents' => 0,
            'saldo_pendiente_cents' => $montoCents,
            'vencimiento' => $validated['vencimiento'],
            'estado' => DeudaEstado::Pendiente,
        ]);

        return response()->json(['data' => $deuda], 201);
    }

    public function indexPagos(): JsonResponse
    {
        $pagos = PagoRecibido::query()
            ->with(['cuentaReceptora:id,nombre,proveedor', 'deuda:id,concepto,cliente_id'])
            ->orderByDesc('fecha_pago')
            ->paginate(50);

        return response()->json($pagos);
    }
}

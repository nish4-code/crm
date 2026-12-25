<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\DebtStatus;
use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Debt;
use App\Models\ReceivedPayment;
use App\Support\MoneyParser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicApiController extends Controller
{
    public function indexClients(): JsonResponse
    {
        $clients = Client::query()
            ->orderByDesc('id')
            ->paginate(50);

        return response()->json($clients);
    }

    public function storeClient(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'full_name' => ['required', 'string', 'max:180'],
            'document_number' => ['nullable', 'string', 'max:20'],
            'phone' => ['nullable', 'string', 'max:20'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $client = Client::query()->create([
            ...$validated,
            'is_active' => true,
        ]);

        return response()->json(['data' => $client], 201);
    }

    public function indexDebts(Request $request): JsonResponse
    {
        $debts = Debt::query()
            ->with('client:id,full_name,document_number')
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->string('status')->toString()))
            ->orderByDesc('id')
            ->paginate(50);

        return response()->json($debts);
    }

    public function storeDebt(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'client_id' => ['required', 'uuid'],
            'concept' => ['required', 'string', 'max:180'],
            'amount_cents' => ['nullable', 'integer', 'min:1'],
            'amount_soles' => ['nullable', 'string'],
            'due_date' => ['required', 'date'],
        ]);

        $client = Client::query()->findOrFail((string) $validated['client_id']);
        $amountCents = isset($validated['amount_cents'])
            ? (int) $validated['amount_cents']
            : MoneyParser::solesToCents((string) ($validated['amount_soles'] ?? '0'));

        if ($amountCents <= 0) {
            return response()->json(['message' => 'Monto inválido.'], 422);
        }

        $debt = Debt::query()->create([
            'company_id' => $client->company_id,
            'client_id' => $client->id,
            'concept' => $validated['concept'],
            'amount_cents' => $amountCents,
            'paid_amount_cents' => 0,
            'pending_balance_cents' => $amountCents,
            'due_date' => $validated['due_date'],
            'status' => DebtStatus::Pending,
        ]);

        return response()->json(['data' => $debt], 201);
    }

    public function indexPayments(): JsonResponse
    {
        $payments = ReceivedPayment::query()
            ->with(['receivingAccount:id,name,provider', 'debt:id,concept,client_id'])
            ->orderByDesc('payment_date')
            ->paginate(50);

        return response()->json($payments);
    }
}

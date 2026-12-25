<?php

namespace App\Http\Controllers\Web;

use App\Enums\DebtStatus;
use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Debt;
use App\Services\Reconciliation\AliasNormalizer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SearchController extends Controller
{
    public function __construct(
        private readonly AliasNormalizer $normalizer,
    ) {}

    public function clients(Request $request): JsonResponse
    {
        $search = trim($request->string('q')->toString());
        $normalizedSearch = $this->normalizer->normalize($search);

        $clients = Client::query()
            ->where('is_active', true)
            ->when($search !== '', function ($query) use ($search, $normalizedSearch): void {
                $like = '%'.$search.'%';
                $normalizedLike = '%'.($normalizedSearch ?? strtolower($search)).'%';

                $query->where(function ($nested) use ($like, $normalizedLike): void {
                    $nested->where('full_name', 'like', $like)
                        ->orWhere('document_number', 'like', $like)
                        ->orWhereHas('aliases', function ($aliasQuery) use ($normalizedLike): void {
                            $aliasQuery->where('normalized_alias', 'like', $normalizedLike);
                        });
                });
            })
            ->orderBy('full_name')
            ->limit(25)
            ->get(['id', 'full_name', 'document_number']);

        return response()->json(['data' => $clients]);
    }

    public function availableDebts(Request $request): JsonResponse
    {
        $search = trim($request->string('q')->toString());
        $amountCents = $request->filled('amount_cents') ? (int) $request->input('amount_cents') : null;

        $query = Debt::query()
            ->with('client:id,full_name,document_number')
            ->whereIn('status', [DebtStatus::Pending, DebtStatus::PartiallyPaid, DebtStatus::UnderReview])
            ->when($search !== '', function ($builder) use ($search): void {
                $like = '%'.$search.'%';
                $builder->where(function ($nested) use ($like): void {
                    $nested->where('concept', 'like', $like)
                        ->orWhereHas('client', function ($clientQuery) use ($like): void {
                            $clientQuery->where('full_name', 'like', $like)
                                ->orWhere('document_number', 'like', $like);
                        });
                });
            });

        if ($amountCents !== null) {
            $query->orderByRaw('case when amount_cents = ? then 0 else 1 end', [$amountCents]);
        }

        $debts = $query
            ->orderBy('due_date')
            ->orderByDesc('id')
            ->limit(30)
            ->get()
            ->map(fn (Debt $debt): array => [
                'id' => $debt->id,
                'concept' => $debt->concept,
                'amount_cents' => $debt->amount_cents,
                'pending_balance_cents' => $debt->pending_balance_cents,
                'due_date' => $debt->due_date->format('Y-m-d'),
                'status' => $debt->status->value,
                'client_id' => $debt->client_id,
                'client_name' => $debt->client?->full_name ?? 'Sin cliente',
                'client_document' => $debt->client?->document_number,
            ]);

        return response()->json(['data' => $debts]);
    }
}

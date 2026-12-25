<?php

namespace App\Services\Reconciliation;

use App\Enums\DebtStatus;
use App\Models\Debt;
use App\Models\ReceivedPayment;
use Illuminate\Support\Collection;

final class CandidateScoringService
{
    public function __construct(
        private readonly AliasNormalizer $normalizer,
    ) {}

    public function suggestForPayment(ReceivedPayment $payment, Collection $openDebts): array
    {
        if ($openDebts->isEmpty()) {
            return [];
        }

        $payer = $payment->payer_normalized ?? '';
        $amount = (int) ($payment->amount_cents ?? 0);

        $scored = [];

        foreach ($openDebts as $debt) {
            $score = 0;
            $reasons = [];

            $balance = $debt->pending_balance_cents > 0 ? $debt->pending_balance_cents : $debt->amount_cents;

            if ($amount > 0 && $balance === $amount) {
                $score += 50;
                $reasons[] = 'Monto exacto';
            } elseif ($amount > 0 && $amount < $balance) {
                $score += 20;
                $reasons[] = 'Abono parcial posible';
            } elseif ($amount > 0 && abs($balance - $amount) <= 500) {
                $score += 15;
                $reasons[] = 'Monto cercano';
            }

            if ($payer !== '') {
                $clientName = $this->normalizer->normalize($debt->client?->full_name ?? '') ?? '';
                if ($clientName !== '') {
                    $percent = 0.0;
                    similar_text($payer, $clientName, $percent);

                    if ($percent >= 70) {
                        $score += 45;
                        $reasons[] = 'Nombre muy similar';
                    } elseif ($percent >= 45) {
                        $score += 25;
                        $reasons[] = 'Nombre similar';
                    } elseif ($this->sharesFirstToken($payer, $clientName)) {
                        $score += 20;
                        $reasons[] = 'Coincide primer nombre';
                    }
                }
            }

            if ($score >= 25) {
                $scored[] = [
                    'id' => $debt->id,
                    'concept' => $debt->concept,
                    'amount_cents' => $debt->amount_cents,
                    'pending_balance_cents' => $balance,
                    'due_date' => $debt->due_date->format('Y-m-d'),
                    'client_id' => $debt->client_id,
                    'client_name' => $debt->client?->full_name ?? 'Sin cliente',
                    'client_document' => $debt->client?->document_number,
                    'score' => min(99, $score),
                    'reason' => implode(' · ', $reasons),
                ];
            }
        }

        usort($scored, fn (array $a, array $b): int => $b['score'] <=> $a['score']);

        return array_slice($scored, 0, 3);
    }

    public function loadOpenDebtsForScoring(): Collection
    {
        return Debt::query()
            ->with('client:id,full_name,document_number')
            ->whereIn('status', [
                DebtStatus::Pending,
                DebtStatus::PartiallyPaid,
                DebtStatus::UnderReview,
            ])
            ->orderBy('due_date')
            ->limit(250)
            ->get();
    }

    private function sharesFirstToken(string $a, string $b): bool
    {
        $tokenA = explode(' ', trim($a))[0] ?? '';
        $tokenB = explode(' ', trim($b))[0] ?? '';

        return strlen($tokenA) >= 3 && $tokenA === $tokenB;
    }
}

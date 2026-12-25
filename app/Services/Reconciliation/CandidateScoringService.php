<?php

namespace App\Services\Reconciliation;

use App\Enums\DeudaEstado;
use App\Models\Deuda;
use App\Models\PagoRecibido;
use Illuminate\Support\Collection;

final class CandidateScoringService
{
    public function __construct(
        private readonly AliasNormalizer $normalizer,
    ) {}

    public function suggestForPayment(PagoRecibido $pago, Collection $openDeudas): array
    {
        if ($openDeudas->isEmpty()) {
            return [];
        }

        $pagador = $pago->pagador_normalizado ?? '';
        $monto = (int) ($pago->monto_cents ?? 0);

        $scored = [];

        foreach ($openDeudas as $deuda) {
            $score = 0;
            $razones = [];

            $saldo = $deuda->saldo_pendiente_cents > 0 ? $deuda->saldo_pendiente_cents : $deuda->monto_cents;

            if ($monto > 0 && $saldo === $monto) {
                $score += 50;
                $razones[] = 'Monto exacto';
            } elseif ($monto > 0 && $monto < $saldo) {
                $score += 20;
                $razones[] = 'Abono parcial posible';
            } elseif ($monto > 0 && abs($saldo - $monto) <= 500) {
                $score += 15;
                $razones[] = 'Monto cercano';
            }

            if ($pagador !== '') {
                $clienteNombre = $this->normalizer->normalize($deuda->cliente?->nombre_completo ?? '') ?? '';
                if ($clienteNombre !== '') {
                    $percent = 0.0;
                    similar_text($pagador, $clienteNombre, $percent);

                    if ($percent >= 70) {
                        $score += 45;
                        $razones[] = 'Nombre muy similar';
                    } elseif ($percent >= 45) {
                        $score += 25;
                        $razones[] = 'Nombre similar';
                    } elseif ($this->sharesFirstToken($pagador, $clienteNombre)) {
                        $score += 20;
                        $razones[] = 'Coincide primer nombre';
                    }
                }
            }

            if ($score >= 25) {
                $scored[] = [
                    'id' => $deuda->id,
                    'concepto' => $deuda->concepto,
                    'monto_cents' => $deuda->monto_cents,
                    'saldo_pendiente_cents' => $saldo,
                    'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                    'cliente_id' => $deuda->cliente_id,
                    'cliente_nombre' => $deuda->cliente?->nombre_completo ?? 'Sin cliente',
                    'cliente_documento' => $deuda->cliente?->documento,
                    'score' => min(99, $score),
                    'razon' => implode(' · ', $razones),
                ];
            }
        }

        usort($scored, fn (array $a, array $b): int => $b['score'] <=> $a['score']);

        return array_slice($scored, 0, 3);
    }

    public function loadOpenDeudasForScoring(): Collection
    {
        return Deuda::query()
            ->with('cliente:id,nombre_completo,documento')
            ->whereIn('estado', [
                DeudaEstado::Pendiente,
                DeudaEstado::ParcialmentePagada,
                DeudaEstado::EnVerificacion,
            ])
            ->orderBy('vencimiento')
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

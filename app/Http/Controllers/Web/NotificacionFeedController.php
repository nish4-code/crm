<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Enums\PagoEstado;
use App\Http\Controllers\Controller;
use App\Models\Deuda;
use App\Models\Dispositivo;
use App\Models\PagoRecibido;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificacionFeedController extends Controller
{
    public function feed(Request $request): JsonResponse
    {
        $tz = 'America/Lima';
        $now = CarbonImmutable::now($tz);
        $today = $now->format('Y-m-d');
        $leidasAt = $request->user()->notificaciones_leidas_at;

        $pendingReviewCount = PagoRecibido::query()
            ->where('estado', PagoEstado::EnRevision)
            ->count();

        $items = [];

        $pagosRecientes = PagoRecibido::query()
            ->with('cuentaReceptora:id,nombre')
            ->where('created_at', '>=', $now->subHours(24))
            ->orderByDesc('created_at')
            ->limit(8)
            ->get();

        foreach ($pagosRecientes as $pago) {
            $esRevision = $pago->estado === PagoEstado::EnRevision;
            $monto = MoneyParser::formatCents((int) ($pago->monto_cents ?? 0));
            $pagador = $pago->pagador_raw ?? 'Pagador sin identificar';

            $items[] = [
                'id' => 'pago-'.$pago->id,
                'tipo' => $esRevision ? 'pago_revision' : 'pago_conciliado',
                'titulo' => $esRevision ? "Pago por revisar: {$monto}" : "Pago conciliado: {$monto}",
                'detalle' => "{$pagador} · ".($pago->cuentaReceptora?->nombre ?? 'Cuenta'),
                'href' => $esRevision ? '/revision' : '/dashboard',
                'fecha' => $pago->created_at?->setTimezone($tz)->toIso8601String(),
                'leida' => $leidasAt !== null && $pago->created_at !== null && $pago->created_at->lte($leidasAt),
            ];
        }

        $vencenHoyCount = Deuda::query()
            ->whereIn('estado', [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada])
            ->whereDate('vencimiento', $today)
            ->count();

        if ($vencenHoyCount > 0) {
            $items[] = [
                'id' => 'vencen-hoy-'.$today,
                'tipo' => 'vencimiento',
                'titulo' => "{$vencenHoyCount} cuotas vencen hoy",
                'detalle' => 'Envía recordatorios por WhatsApp antes del cierre del día.',
                'href' => '/cobranza',
                'fecha' => $now->startOfDay()->toIso8601String(),
                'leida' => $leidasAt !== null && $leidasAt->gte($now->startOfDay()),
            ];
        }

        $dispositivosSinSenal = Dispositivo::query()
            ->where('activo', true)
            ->where(function ($q) use ($now): void {
                $q->whereNull('ultimo_ping_at')
                    ->orWhere('ultimo_ping_at', '<', $now->subMinutes(30));
            })
            ->limit(3)
            ->get();

        foreach ($dispositivosSinSenal as $disp) {
            $items[] = [
                'id' => 'disp-'.$disp->id,
                'tipo' => 'dispositivo_alerta',
                'titulo' => "Dispositivo sin señal: {$disp->nombre}",
                'detalle' => 'Lleva más de 30 minutos sin reportar ping.',
                'href' => '/configuracion/cuentas',
                'fecha' => ($disp->ultimo_ping_at ?? $disp->created_at)?->setTimezone($tz)->toIso8601String(),
                'leida' => $leidasAt !== null && $leidasAt->gte($now->subMinutes(30)),
            ];
        }

        usort($items, fn (array $a, array $b): int => strcmp((string) ($b['fecha'] ?? ''), (string) ($a['fecha'] ?? '')));
        $items = array_slice($items, 0, 12);

        $unreadCount = count(array_filter($items, fn (array $item): bool => ! $item['leida']));

        return response()->json([
            'pending_review_count' => $pendingReviewCount,
            'unread_count' => $unreadCount,
            'checked_at' => $now->format('H:i:s'),
            'items' => $items,
        ]);
    }

    public function marcarLeidas(Request $request): JsonResponse
    {
        $request->user()->forceFill([
            'notificaciones_leidas_at' => now(),
        ])->save();

        return response()->json(['ok' => true]);
    }
}

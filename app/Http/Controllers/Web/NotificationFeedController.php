<?php

namespace App\Http\Controllers\Web;

use App\Enums\DebtStatus;
use App\Enums\PaymentStatus;
use App\Http\Controllers\Controller;
use App\Models\Debt;
use App\Models\Device;
use App\Models\ReceivedPayment;
use App\Support\MoneyParser;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationFeedController extends Controller
{
    public function feed(Request $request): JsonResponse
    {
        $tz = 'America/Lima';
        $now = CarbonImmutable::now($tz);
        $today = $now->format('Y-m-d');
        $readAt = $request->user()->notifications_read_at;

        $pendingReviewCount = ReceivedPayment::query()
            ->where('status', PaymentStatus::InReview)
            ->count();

        $items = [];

        $recentPayments = ReceivedPayment::query()
            ->with('receivingAccount:id,name')
            ->where('created_at', '>=', $now->subHours(24))
            ->orderByDesc('created_at')
            ->limit(8)
            ->get();

        foreach ($recentPayments as $payment) {
            $isReview = $payment->status === PaymentStatus::InReview;
            $amount = MoneyParser::formatCents((int) ($payment->amount_cents ?? 0));
            $payer = $payment->payer_raw ?? 'Pagador sin identificar';

            $items[] = [
                'id' => 'payment-'.$payment->id,
                'type' => $isReview ? 'payment_review' : 'payment_reconciled',
                'title' => $isReview ? "Pago por revisar: {$amount}" : "Pago conciliado: {$amount}",
                'detail' => "{$payer} · ".($payment->receivingAccount?->name ?? 'Cuenta'),
                'href' => $isReview ? '/reconciliation' : '/dashboard',
                'date' => $payment->created_at?->setTimezone($tz)->toIso8601String(),
                'read' => $readAt !== null && $payment->created_at !== null && $payment->created_at->lte($readAt),
            ];
        }

        $dueTodayCount = Debt::query()
            ->whereIn('status', [DebtStatus::Pending, DebtStatus::PartiallyPaid])
            ->whereDate('due_date', $today)
            ->count();

        if ($dueTodayCount > 0) {
            $items[] = [
                'id' => 'due-today-'.$today,
                'type' => 'due_date',
                'title' => "{$dueTodayCount} cuotas vencen hoy",
                'detail' => 'Envía recordatorios por WhatsApp antes del cierre del día.',
                'href' => '/collections',
                'date' => $now->startOfDay()->toIso8601String(),
                'read' => $readAt !== null && $readAt->gte($now->startOfDay()),
            ];
        }

        $offlineDevices = Device::query()
            ->where('is_active', true)
            ->where(function ($q) use ($now): void {
                $q->whereNull('last_ping_at')
                    ->orWhere('last_ping_at', '<', $now->subMinutes(30));
            })
            ->limit(3)
            ->get();

        foreach ($offlineDevices as $device) {
            $items[] = [
                'id' => 'device-'.$device->id,
                'type' => 'device_alert',
                'title' => "Dispositivo sin señal: {$device->name}",
                'detail' => 'Lleva más de 30 minutos sin reportar ping.',
                'href' => '/settings/accounts',
                'date' => ($device->last_ping_at ?? $device->created_at)?->setTimezone($tz)->toIso8601String(),
                'read' => $readAt !== null && $readAt->gte($now->subMinutes(30)),
            ];
        }

        usort($items, fn (array $a, array $b): int => strcmp((string) ($b['date'] ?? ''), (string) ($a['date'] ?? '')));
        $items = array_slice($items, 0, 12);

        $unreadCount = count(array_filter($items, fn (array $item): bool => ! $item['read']));

        return response()->json([
            'pending_review_count' => $pendingReviewCount,
            'unread_count' => $unreadCount,
            'checked_at' => $now->format('H:i:s'),
            'items' => $items,
        ]);
    }

    public function markRead(Request $request): JsonResponse
    {
        $request->user()->forceFill([
            'notifications_read_at' => now(),
        ])->save();

        return response()->json(['ok' => true]);
    }
}

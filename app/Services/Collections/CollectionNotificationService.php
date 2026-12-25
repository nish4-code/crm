<?php

namespace App\Services\Collections;

use App\Models\Client;
use App\Models\CollectionNotification;
use App\Models\Debt;
use App\Support\MoneyParser;

final class CollectionNotificationService
{
    public function renderTemplate(string $body, Client $client, ?Debt $debt, string $portalBaseUrl): string
    {
        $amount = $debt
            ? MoneyParser::formatCents($debt->pending_balance_cents > 0 ? $debt->pending_balance_cents : $debt->amount_cents)
            : 'S/ 0.00';
        $dueDate = $debt ? $debt->due_date->format('d/m/Y') : '-';
        $concept = $debt?->concept ?? 'Estado de cuenta';
        $portalUrl = rtrim($portalBaseUrl, '/').'/portal/'.$client->portal_token;

        return strtr($body, [
            '{cliente}' => $client->full_name,
            '{concepto}' => $concept,
            '{monto}' => $amount,
            '{vencimiento}' => $dueDate,
            '{portal_url}' => $portalUrl,
        ]);
    }

    public function dispatch(
        Client $client,
        ?Debt $debt,
        string $channel,
        string $message,
        ?string $userId = null,
    ): CollectionNotification {
        $destination = $channel === 'email'
            ? ($client->notes ?: 'sin-correo')
            : ($client->phone ?: 'sin-telefono');

        return CollectionNotification::query()->create([
            'company_id' => $client->company_id,
            'client_id' => $client->id,
            'debt_id' => $debt?->id,
            'channel' => $channel,
            'destination' => $destination,
            'message' => $message,
            'status' => 'sent',
            'provider_response' => 'Registrado en bandeja omnicanal',
            'sent_at' => now(),
            'created_by' => $userId,
        ]);
    }
}

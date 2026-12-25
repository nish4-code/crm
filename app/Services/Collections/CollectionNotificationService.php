<?php

namespace App\Services\Collections;

use App\Models\Cliente;
use App\Models\Deuda;
use App\Models\NotificacionCobranza;
use App\Support\MoneyParser;

final class CollectionNotificationService
{
    public function renderTemplate(string $cuerpo, Cliente $cliente, ?Deuda $deuda, string $portalBaseUrl): string
    {
        $monto = $deuda ? MoneyParser::formatCents($deuda->saldo_pendiente_cents > 0 ? $deuda->saldo_pendiente_cents : $deuda->monto_cents) : 'S/ 0.00';
        $vencimiento = $deuda ? $deuda->vencimiento->format('d/m/Y') : '-';
        $concepto = $deuda?->concepto ?? 'Estado de cuenta';
        $portalUrl = rtrim($portalBaseUrl, '/').'/portal/'.$cliente->portal_token;

        return strtr($cuerpo, [
            '{cliente}' => $cliente->nombre_completo,
            '{concepto}' => $concepto,
            '{monto}' => $monto,
            '{vencimiento}' => $vencimiento,
            '{portal_url}' => $portalUrl,
        ]);
    }

    public function dispatch(
        Cliente $cliente,
        ?Deuda $deuda,
        string $canal,
        string $mensaje,
        ?string $userId = null,
    ): NotificacionCobranza {
        $destino = $canal === 'email'
            ? ($cliente->notas ?: 'sin-correo')
            : ($cliente->telefono ?: 'sin-telefono');

        return NotificacionCobranza::query()->create([
            'empresa_id' => $cliente->empresa_id,
            'cliente_id' => $cliente->id,
            'deuda_id' => $deuda?->id,
            'canal' => $canal,
            'destino' => $destino,
            'mensaje' => $mensaje,
            'estado' => 'enviada',
            'respuesta_proveedor' => 'Registrado en bandeja omnicanal',
            'enviada_at' => now(),
            'created_by' => $userId,
        ]);
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NotificacionCobranza extends Model
{
    use BelongsToEmpresa;

    protected $table = 'notificaciones_cobranza';

    protected $fillable = [
        'empresa_id',
        'cliente_id',
        'deuda_id',
        'canal',
        'destino',
        'mensaje',
        'estado',
        'respuesta_proveedor',
        'enviada_at',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'enviada_at' => 'datetime',
        ];
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class, 'cliente_id');
    }

    public function deuda(): BelongsTo
    {
        return $this->belongsTo(Deuda::class, 'deuda_id');
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WebhookEntrega extends Model
{
    use BelongsToEmpresa;

    protected $table = 'webhook_entregas';

    public $timestamps = false;

    protected $fillable = [
        'empresa_id',
        'webhook_endpoint_id',
        'evento',
        'payload',
        'estado_http',
        'exitoso',
        'respuesta',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'payload' => 'array',
            'estado_http' => 'integer',
            'exitoso' => 'boolean',
            'created_at' => 'datetime',
        ];
    }

    public function endpoint(): BelongsTo
    {
        return $this->belongsTo(WebhookEndpoint::class, 'webhook_endpoint_id');
    }
}

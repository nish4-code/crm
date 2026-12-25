<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WebhookEndpoint extends Model
{
    use BelongsToEmpresa;

    protected $table = 'webhook_endpoints';

    protected $fillable = [
        'empresa_id',
        'nombre',
        'url',
        'secret_hmac',
        'eventos',
        'activo',
        'ultimo_envio_at',
        'ultimo_estado_http',
    ];

    protected function casts(): array
    {
        return [
            'eventos' => 'array',
            'activo' => 'boolean',
            'ultimo_envio_at' => 'datetime',
            'ultimo_estado_http' => 'integer',
        ];
    }

    public function entregas(): HasMany
    {
        return $this->hasMany(WebhookEntrega::class, 'webhook_endpoint_id');
    }
}

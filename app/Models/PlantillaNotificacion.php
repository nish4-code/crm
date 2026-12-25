<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;

class PlantillaNotificacion extends Model
{
    use BelongsToEmpresa;

    protected $table = 'plantillas_notificacion';

    protected $fillable = [
        'empresa_id',
        'nombre',
        'canal',
        'evento',
        'asunto',
        'cuerpo',
        'activo',
    ];

    protected function casts(): array
    {
        return [
            'activo' => 'boolean',
        ];
    }
}

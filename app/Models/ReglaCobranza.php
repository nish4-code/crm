<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;

class ReglaCobranza extends Model
{
    use BelongsToEmpresa;

    protected $table = 'reglas_cobranza';

    protected $fillable = [
        'empresa_id',
        'nombre',
        'dias_relativos',
        'accion',
        'canal',
        'mensaje_plantilla',
        'activo',
    ];

    protected function casts(): array
    {
        return [
            'dias_relativos' => 'integer',
            'activo' => 'boolean',
        ];
    }
}

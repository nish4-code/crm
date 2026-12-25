<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;

class ApiTokenEmpresa extends Model
{
    use BelongsToEmpresa;

    protected $table = 'api_tokens_empresa';

    protected $fillable = [
        'empresa_id',
        'nombre',
        'token_hash',
        'token_prefix',
        'permisos',
        'activo',
        'ultimo_uso_at',
    ];

    protected function casts(): array
    {
        return [
            'permisos' => 'array',
            'activo' => 'boolean',
            'ultimo_uso_at' => 'datetime',
        ];
    }
}

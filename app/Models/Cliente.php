<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Cliente extends Model
{
    use BelongsToEmpresa;

    protected $table = 'clientes';

    protected $fillable = [
        'empresa_id',
        'nombre_completo',
        'documento',
        'telefono',
        'notas',
        'activo',
    ];

    protected function casts(): array
    {
        return [
            'activo' => 'boolean',
        ];
    }

    public function aliases(): HasMany
    {
        return $this->hasMany(ClienteAlias::class, 'cliente_id');
    }

    public function deudas(): HasMany
    {
        return $this->hasMany(Deuda::class, 'cliente_id');
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Empresa extends Model
{
    use HasUuids;
    protected $table = 'empresas';

    protected $fillable = [
        'nombre',
        'slug',
        'ruc',
        'plan_saas',
        'limite_dispositivos',
        'limite_clientes',
        'activo',
    ];

    protected function casts(): array
    {
        return [
            'activo' => 'boolean',
            'limite_dispositivos' => 'integer',
            'limite_clientes' => 'integer',
        ];
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'empresa_id');
    }

    public function clientes(): HasMany
    {
        return $this->hasMany(Cliente::class, 'empresa_id');
    }

    public function cuentasReceptoras(): HasMany
    {
        return $this->hasMany(CuentaReceptora::class, 'empresa_id');
    }

    public function dispositivos(): HasMany
    {
        return $this->hasMany(Dispositivo::class, 'empresa_id');
    }
}

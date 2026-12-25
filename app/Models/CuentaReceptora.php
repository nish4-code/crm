<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CuentaReceptora extends Model
{
    use BelongsToEmpresa;

    protected $table = 'cuentas_receptoras';

    protected $fillable = [
        'empresa_id',
        'nombre',
        'proveedor',
        'identificador',
        'titular_alias_propio',
        'activo',
    ];

    protected function casts(): array
    {
        return [
            'activo' => 'boolean',
        ];
    }

    public function dispositivos(): HasMany
    {
        return $this->hasMany(Dispositivo::class, 'cuenta_receptora_id');
    }

    public function pagosRecibidos(): HasMany
    {
        return $this->hasMany(PagoRecibido::class, 'cuenta_receptora_id');
    }
}

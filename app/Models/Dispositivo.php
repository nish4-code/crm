<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Dispositivo extends Model
{
    use BelongsToEmpresa;

    protected $table = 'dispositivos';

    protected $fillable = [
        'empresa_id',
        'cuenta_receptora_id',
        'nombre',
        'api_key_hash',
        'api_key_prefix',
        'activo',
        'ultimo_ping_at',
    ];

    protected $hidden = [
        'api_key_hash',
    ];

    protected function casts(): array
    {
        return [
            'activo' => 'boolean',
            'ultimo_ping_at' => 'datetime',
        ];
    }

    public function cuentaReceptora(): BelongsTo
    {
        return $this->belongsTo(CuentaReceptora::class, 'cuenta_receptora_id');
    }

    public function avisosCrudos(): HasMany
    {
        return $this->hasMany(AvisoCrudo::class, 'dispositivo_id');
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Plan extends Model
{
    use BelongsToEmpresa;

    protected $table = 'planes';

    protected $fillable = [
        'empresa_id',
        'nombre',
        'descripcion',
        'monto_cents',
        'periodicidad',
        'dia_vencimiento_default',
        'mora_diaria_cents',
        'activo',
    ];

    protected function casts(): array
    {
        return [
            'monto_cents' => 'integer',
            'dia_vencimiento_default' => 'integer',
            'mora_diaria_cents' => 'integer',
            'activo' => 'boolean',
        ];
    }

    public function suscripciones(): HasMany
    {
        return $this->hasMany(Suscripcion::class, 'plan_id');
    }
}

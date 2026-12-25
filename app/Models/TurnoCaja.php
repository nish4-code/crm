<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TurnoCaja extends Model
{
    use BelongsToEmpresa;

    protected $table = 'turnos_caja';

    protected $fillable = [
        'empresa_id',
        'sucursal_id',
        'usuario_id',
        'estado',
        'monto_inicial_cents',
        'efectivo_esperado_cents',
        'efectivo_contado_cents',
        'diferencia_cents',
        'digital_conciliado_cents',
        'observaciones',
        'abierto_at',
        'cerrado_at',
    ];

    protected function casts(): array
    {
        return [
            'monto_inicial_cents' => 'integer',
            'efectivo_esperado_cents' => 'integer',
            'efectivo_contado_cents' => 'integer',
            'diferencia_cents' => 'integer',
            'digital_conciliado_cents' => 'integer',
            'abierto_at' => 'datetime',
            'cerrado_at' => 'datetime',
        ];
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuario_id');
    }

    public function sucursal(): BelongsTo
    {
        return $this->belongsTo(Sucursal::class, 'sucursal_id');
    }
}

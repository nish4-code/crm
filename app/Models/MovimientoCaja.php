<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MovimientoCaja extends Model
{
    use BelongsToEmpresa;

    protected $table = 'movimientos_caja';

    protected $fillable = [
        'empresa_id',
        'turno_caja_id',
        'usuario_id',
        'tipo',
        'categoria',
        'monto_cents',
        'descripcion',
        'comprobante_ref',
        'fecha_movimiento',
    ];

    protected function casts(): array
    {
        return [
            'monto_cents' => 'integer',
            'fecha_movimiento' => 'datetime',
        ];
    }

    public function turno(): BelongsTo
    {
        return $this->belongsTo(TurnoCaja::class, 'turno_caja_id');
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuario_id');
    }
}

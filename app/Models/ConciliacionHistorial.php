<?php

namespace App\Models;

use App\Enums\HistorialAccion;
use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ConciliacionHistorial extends Model
{
    use BelongsToEmpresa;

    protected $table = 'conciliacion_historial';

    public const UPDATED_AT = null;

    protected $fillable = [
        'empresa_id',
        'pago_recibido_id',
        'deuda_id',
        'usuario_id',
        'accion',
        'motivo',
        'estado_anterior',
        'estado_nuevo',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'accion' => HistorialAccion::class,
            'estado_anterior' => 'array',
            'estado_nuevo' => 'array',
            'created_at' => 'datetime',
        ];
    }

    public function pagoRecibido(): BelongsTo
    {
        return $this->belongsTo(PagoRecibido::class, 'pago_recibido_id');
    }

    public function deuda(): BelongsTo
    {
        return $this->belongsTo(Deuda::class, 'deuda_id');
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuario_id');
    }
}

<?php

namespace App\Models;

use App\Enums\DeudaEstado;
use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Deuda extends Model
{
    use BelongsToEmpresa;

    protected $table = 'deudas';

    protected $fillable = [
        'empresa_id',
        'cliente_id',
        'concepto',
        'monto_cents',
        'vencimiento',
        'estado',
        'pago_asignado_id',
        'empate_pago_id',
        'pagada_at',
    ];

    protected function casts(): array
    {
        return [
            'monto_cents' => 'integer',
            'vencimiento' => 'date',
            'estado' => DeudaEstado::class,
            'pagada_at' => 'datetime',
        ];
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class, 'cliente_id');
    }

    public function pagoAsignado(): BelongsTo
    {
        return $this->belongsTo(PagoRecibido::class, 'pago_asignado_id');
    }

    public function empatePago(): BelongsTo
    {
        return $this->belongsTo(PagoRecibido::class, 'empate_pago_id');
    }
}

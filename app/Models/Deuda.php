<?php

namespace App\Models;

use App\Enums\DeudaEstado;
use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Deuda extends Model
{
    use BelongsToEmpresa;

    protected $table = 'deudas';

    protected $fillable = [
        'empresa_id',
        'cliente_id',
        'suscripcion_id',
        'cobrador_id',
        'concepto',
        'monto_cents',
        'monto_pagado_cents',
        'saldo_pendiente_cents',
        'vencimiento',
        'estado',
        'pago_asignado_id',
        'empate_pago_id',
        'pagada_at',
    ];

    protected static function booted(): void
    {
        static::creating(function (Deuda $deuda): void {
            if ($deuda->monto_pagado_cents === null) {
                $deuda->monto_pagado_cents = 0;
            }
            if ($deuda->saldo_pendiente_cents === null) {
                $deuda->saldo_pendiente_cents = max(0, (int) $deuda->monto_cents - (int) $deuda->monto_pagado_cents);
            }
        });
    }

    protected function casts(): array
    {
        return [
            'monto_cents' => 'integer',
            'monto_pagado_cents' => 'integer',
            'saldo_pendiente_cents' => 'integer',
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

    public function aplicaciones(): HasMany
    {
        return $this->hasMany(PagoAplicacion::class, 'deuda_id');
    }

    public function suscripcion(): BelongsTo
    {
        return $this->belongsTo(Suscripcion::class, 'suscripcion_id');
    }

    public function cobrador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cobrador_id');
    }

    public function promesas(): HasMany
    {
        return $this->hasMany(PromesaPago::class, 'deuda_id');
    }

    public function ajustes(): HasMany
    {
        return $this->hasMany(DeudaAjuste::class, 'deuda_id');
    }
}

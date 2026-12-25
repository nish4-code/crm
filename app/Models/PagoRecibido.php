<?php

namespace App\Models;

use App\Enums\MotivoRevision;
use App\Enums\PagoEstado;
use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PagoRecibido extends Model
{
    use BelongsToEmpresa;

    protected $table = 'pagos_recibidos';

    protected $fillable = [
        'empresa_id',
        'aviso_crudo_id',
        'cuenta_receptora_id',
        'proveedor',
        'pagador_raw',
        'pagador_normalizado',
        'monto_cents',
        'monto_aplicado_cents',
        'monto_disponible_cents',
        'codigo_seguridad',
        'fecha_pago',
        'estado',
        'motivo_revision',
        'deuda_id',
        'resuelto_por',
        'resuelto_at',
    ];

    protected static function booted(): void
    {
        static::creating(function (PagoRecibido $pago): void {
            if ($pago->monto_aplicado_cents === null) {
                $pago->monto_aplicado_cents = 0;
            }
            if ($pago->monto_disponible_cents === null) {
                $pago->monto_disponible_cents = max(0, (int) ($pago->monto_cents ?? 0) - (int) $pago->monto_aplicado_cents);
            }
        });
    }

    protected function casts(): array
    {
        return [
            'monto_cents' => 'integer',
            'monto_aplicado_cents' => 'integer',
            'monto_disponible_cents' => 'integer',
            'fecha_pago' => 'datetime',
            'estado' => PagoEstado::class,
            'motivo_revision' => MotivoRevision::class,
            'resuelto_at' => 'datetime',
        ];
    }

    public function avisoCrudo(): BelongsTo
    {
        return $this->belongsTo(AvisoCrudo::class, 'aviso_crudo_id');
    }

    public function cuentaReceptora(): BelongsTo
    {
        return $this->belongsTo(CuentaReceptora::class, 'cuenta_receptora_id');
    }

    public function deuda(): BelongsTo
    {
        return $this->belongsTo(Deuda::class, 'deuda_id');
    }

    public function resueltoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resuelto_por');
    }

    public function deudasEmpatadas(): HasMany
    {
        return $this->hasMany(Deuda::class, 'empate_pago_id');
    }

    public function historial(): HasMany
    {
        return $this->hasMany(ConciliacionHistorial::class, 'pago_recibido_id');
    }

    public function aplicaciones(): HasMany
    {
        return $this->hasMany(PagoAplicacion::class, 'pago_recibido_id');
    }
}

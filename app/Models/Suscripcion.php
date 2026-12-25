<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Suscripcion extends Model
{
    use BelongsToEmpresa;

    protected $table = 'suscripciones';

    protected $fillable = [
        'empresa_id',
        'cliente_id',
        'plan_id',
        'estado',
        'fecha_inicio',
        'proximo_vencimiento',
        'monto_personalizado_cents',
        'dia_vencimiento',
        'ultimo_periodo_generado',
    ];

    protected function casts(): array
    {
        return [
            'fecha_inicio' => 'date',
            'proximo_vencimiento' => 'date',
            'monto_personalizado_cents' => 'integer',
            'dia_vencimiento' => 'integer',
        ];
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class, 'cliente_id');
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'plan_id');
    }

    public function deudas(): HasMany
    {
        return $this->hasMany(Deuda::class, 'suscripcion_id');
    }
}

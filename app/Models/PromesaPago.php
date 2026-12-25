<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PromesaPago extends Model
{
    use BelongsToEmpresa;

    protected $table = 'promesas_pago';

    protected $fillable = [
        'empresa_id',
        'cliente_id',
        'deuda_id',
        'usuario_id',
        'monto_prometido_cents',
        'fecha_limite',
        'estado',
        'notas',
        'cumplida_at',
    ];

    protected function casts(): array
    {
        return [
            'monto_prometido_cents' => 'integer',
            'fecha_limite' => 'date',
            'cumplida_at' => 'datetime',
        ];
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class, 'cliente_id');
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

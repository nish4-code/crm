<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TicketSoporte extends Model
{
    use BelongsToEmpresa;

    protected $table = 'tickets_soporte';

    protected $fillable = [
        'empresa_id',
        'cliente_id',
        'deuda_id',
        'asignado_a',
        'creado_por',
        'asunto',
        'descripcion',
        'prioridad',
        'estado',
        'resuelto_at',
    ];

    protected function casts(): array
    {
        return [
            'resuelto_at' => 'datetime',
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

    public function asignado(): BelongsTo
    {
        return $this->belongsTo(User::class, 'asignado_a');
    }

    public function creador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creado_por');
    }
}

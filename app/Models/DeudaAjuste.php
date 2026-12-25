<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DeudaAjuste extends Model
{
    use BelongsToEmpresa;

    protected $table = 'deuda_ajustes';

    protected $fillable = [
        'empresa_id',
        'deuda_id',
        'usuario_id',
        'tipo',
        'monto_cents',
        'motivo',
    ];

    protected function casts(): array
    {
        return [
            'monto_cents' => 'integer',
        ];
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

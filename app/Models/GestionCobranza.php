<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GestionCobranza extends Model
{
    use BelongsToEmpresa;

    protected $table = 'gestiones_cobranza';

    protected $fillable = [
        'empresa_id',
        'cliente_id',
        'deuda_id',
        'usuario_id',
        'canal',
        'resultado',
        'resumen',
        'proximo_contacto_at',
    ];

    protected function casts(): array
    {
        return [
            'proximo_contacto_at' => 'date',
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

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VoucherPortal extends Model
{
    use BelongsToEmpresa;

    protected $table = 'vouchers_portal';

    protected $fillable = [
        'empresa_id',
        'cliente_id',
        'deuda_id',
        'canal',
        'numero_operacion',
        'monto_cents',
        'archivo_path',
        'estado',
        'notas',
        'revisado_por',
        'revisado_at',
        'motivo_rechazo',
    ];

    protected function casts(): array
    {
        return [
            'monto_cents' => 'integer',
            'revisado_at' => 'datetime',
        ];
    }

    public function revisor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'revisado_por');
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class, 'cliente_id');
    }

    public function deuda(): BelongsTo
    {
        return $this->belongsTo(Deuda::class, 'deuda_id');
    }
}

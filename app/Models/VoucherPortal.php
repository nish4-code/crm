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
    ];

    protected function casts(): array
    {
        return [
            'monto_cents' => 'integer',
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
}

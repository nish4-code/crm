<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PagoAplicacion extends Model
{
    use BelongsToEmpresa;

    protected $table = 'pago_aplicaciones';

    protected $fillable = [
        'empresa_id',
        'pago_recibido_id',
        'deuda_id',
        'cliente_id',
        'monto_aplicado_cents',
        'tipo',
        'usuario_id',
        'notas',
    ];

    protected function casts(): array
    {
        return [
            'monto_aplicado_cents' => 'integer',
        ];
    }

    public function pagoRecibido(): BelongsTo
    {
        return $this->belongsTo(PagoRecibido::class, 'pago_recibido_id');
    }

    public function deuda(): BelongsTo
    {
        return $this->belongsTo(Deuda::class, 'deuda_id');
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class, 'cliente_id');
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuario_id');
    }
}

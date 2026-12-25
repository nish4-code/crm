<?php

namespace App\Models;

use App\Enums\AvisoEstado;
use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class AvisoCrudo extends Model
{
    use BelongsToEmpresa;

    protected $table = 'avisos_crudos';

    public $timestamps = false;

    protected $fillable = [
        'empresa_id',
        'dispositivo_id',
        'cuenta_receptora_id',
        'app_origen',
        'titulo_raw',
        'cuerpo_raw',
        'payload_raw',
        'hash_dedupe',
        'estado_proceso',
        'error_detalle',
        'recibido_at',
        'procesado_at',
    ];

    protected function casts(): array
    {
        return [
            'payload_raw' => 'array',
            'estado_proceso' => AvisoEstado::class,
            'recibido_at' => 'datetime',
            'procesado_at' => 'datetime',
        ];
    }

    public function dispositivo(): BelongsTo
    {
        return $this->belongsTo(Dispositivo::class, 'dispositivo_id');
    }

    public function cuentaReceptora(): BelongsTo
    {
        return $this->belongsTo(CuentaReceptora::class, 'cuenta_receptora_id');
    }

    public function pagoRecibido(): HasOne
    {
        return $this->hasOne(PagoRecibido::class, 'aviso_crudo_id');
    }
}

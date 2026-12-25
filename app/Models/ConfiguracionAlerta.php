<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;

class ConfiguracionAlerta extends Model
{
    use BelongsToEmpresa;

    protected $table = 'configuracion_alertas';

    protected $fillable = [
        'empresa_id',
        'correo_habilitado',
        'correo_remitente_nombre',
        'correo_remitente_email',
        'usuarios_destinatarios',
        'correos_adicionales',
        'telegram_habilitado',
        'telegram_bot_token',
        'telegram_chat_id',
        'eventos',
    ];

    protected function casts(): array
    {
        return [
            'correo_habilitado' => 'boolean',
            'telegram_habilitado' => 'boolean',
            'usuarios_destinatarios' => 'array',
            'correos_adicionales' => 'array',
            'eventos' => 'array',
        ];
    }
}

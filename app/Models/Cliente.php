<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Cliente extends Model
{
    use BelongsToEmpresa;

    protected $table = 'clientes';

    protected $fillable = [
        'empresa_id',
        'nombre_completo',
        'documento',
        'telefono',
        'notas',
        'activo',
        'saldo_favor_cents',
        'portal_token',
    ];

    protected static function booted(): void
    {
        static::creating(function (Cliente $cliente): void {
            if ($cliente->portal_token === null || $cliente->portal_token === '') {
                $cliente->portal_token = Str::random(40);
            }
            if ($cliente->saldo_favor_cents === null) {
                $cliente->saldo_favor_cents = 0;
            }
        });
    }

    protected function casts(): array
    {
        return [
            'activo' => 'boolean',
            'saldo_favor_cents' => 'integer',
        ];
    }

    public function aliases(): HasMany
    {
        return $this->hasMany(ClienteAlias::class, 'cliente_id');
    }

    public function deudas(): HasMany
    {
        return $this->hasMany(Deuda::class, 'cliente_id');
    }

    public function suscripciones(): HasMany
    {
        return $this->hasMany(Suscripcion::class, 'cliente_id');
    }
}

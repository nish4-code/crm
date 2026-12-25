<?php

namespace App\Models;

use App\Models\Concerns\BelongsToEmpresa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ClienteAlias extends Model
{
    use BelongsToEmpresa;

    protected $table = 'cliente_alias';

    protected $fillable = [
        'empresa_id',
        'cliente_id',
        'alias_original',
        'alias_normalizado',
        'origen',
        'created_by',
    ];

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class, 'cliente_id');
    }

    public function creador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}

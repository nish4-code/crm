<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ClientAlias extends Model
{
    use BelongsToCompany;

    protected $table = 'client_aliases';

    protected $fillable = [
        'company_id',
        'client_id',
        'raw_alias',
        'normalized_alias',
        'source',
        'created_by',
    ];

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class, 'client_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;

class CompanyApiToken extends Model
{
    use BelongsToCompany;

    protected $table = 'company_api_tokens';

    protected $fillable = [
        'company_id',
        'name',
        'token_hash',
        'token_prefix',
        'abilities',
        'is_active',
        'last_used_at',
    ];

    protected $hidden = [
        'token_hash',
    ];

    protected function casts(): array
    {
        return [
            'abilities' => 'array',
            'is_active' => 'boolean',
            'last_used_at' => 'datetime',
        ];
    }
}

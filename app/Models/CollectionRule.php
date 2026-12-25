<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;

class CollectionRule extends Model
{
    use BelongsToCompany;

    protected $table = 'collection_rules';

    protected $fillable = [
        'company_id',
        'name',
        'relative_days',
        'action',
        'channel',
        'message_template',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'relative_days' => 'integer',
            'is_active' => 'boolean',
        ];
    }
}

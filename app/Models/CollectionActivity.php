<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CollectionActivity extends Model
{
    use BelongsToCompany;

    protected $table = 'collection_activities';

    protected $fillable = [
        'company_id',
        'client_id',
        'debt_id',
        'user_id',
        'channel',
        'outcome',
        'summary',
        'next_followup_at',
    ];

    protected function casts(): array
    {
        return [
            'next_followup_at' => 'date',
        ];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class, 'client_id');
    }

    public function debt(): BelongsTo
    {
        return $this->belongsTo(Debt::class, 'debt_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}

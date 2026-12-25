<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Subscription extends Model
{
    use BelongsToCompany;

    protected $table = 'subscriptions';

    protected $fillable = [
        'company_id',
        'client_id',
        'plan_id',
        'status',
        'start_date',
        'next_due_date',
        'custom_amount_cents',
        'due_day',
        'last_generated_period',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'next_due_date' => 'date',
            'custom_amount_cents' => 'integer',
            'due_day' => 'integer',
        ];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class, 'client_id');
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'plan_id');
    }

    public function debts(): HasMany
    {
        return $this->hasMany(Debt::class, 'subscription_id');
    }
}

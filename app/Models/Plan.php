<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Plan extends Model
{
    use BelongsToCompany;

    protected $table = 'plans';

    protected $fillable = [
        'company_id',
        'name',
        'description',
        'amount_cents',
        'billing_cycle',
        'default_due_day',
        'daily_late_fee_cents',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'amount_cents' => 'integer',
            'default_due_day' => 'integer',
            'daily_late_fee_cents' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class, 'plan_id');
    }
}

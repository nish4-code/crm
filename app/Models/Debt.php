<?php

namespace App\Models;

use App\Enums\DebtStatus;
use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Debt extends Model
{
    use BelongsToCompany;

    protected $table = 'debts';

    protected $fillable = [
        'company_id',
        'client_id',
        'subscription_id',
        'collector_id',
        'concept',
        'amount_cents',
        'paid_amount_cents',
        'pending_balance_cents',
        'due_date',
        'status',
        'assigned_payment_id',
        'tie_payment_id',
        'paid_at',
    ];

    protected function casts(): array
    {
        return [
            'amount_cents' => 'integer',
            'paid_amount_cents' => 'integer',
            'pending_balance_cents' => 'integer',
            'due_date' => 'date',
            'status' => DebtStatus::class,
            'paid_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Debt $debt): void {
            if ($debt->paid_amount_cents === null) {
                $debt->paid_amount_cents = 0;
            }
            if ($debt->pending_balance_cents === null || ($debt->pending_balance_cents === 0 && $debt->status !== DebtStatus::Paid && $debt->status !== DebtStatus::Cancelled)) {
                $debt->pending_balance_cents = max(0, (int) $debt->amount_cents - (int) $debt->paid_amount_cents);
            }
        });
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class, 'client_id');
    }

    public function subscription(): BelongsTo
    {
        return $this->belongsTo(Subscription::class, 'subscription_id');
    }

    public function collector(): BelongsTo
    {
        return $this->belongsTo(User::class, 'collector_id');
    }

    public function assignedPayment(): BelongsTo
    {
        return $this->belongsTo(ReceivedPayment::class, 'assigned_payment_id');
    }

    public function tiePayment(): BelongsTo
    {
        return $this->belongsTo(ReceivedPayment::class, 'tie_payment_id');
    }

    public function applications(): HasMany
    {
        return $this->hasMany(PaymentApplication::class, 'debt_id');
    }

    public function adjustments(): HasMany
    {
        return $this->hasMany(DebtAdjustment::class, 'debt_id');
    }

    public function paymentPromises(): HasMany
    {
        return $this->hasMany(PaymentPromise::class, 'debt_id');
    }
}

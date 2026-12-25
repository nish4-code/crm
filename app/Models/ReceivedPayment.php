<?php

namespace App\Models;

use App\Enums\PaymentStatus;
use App\Enums\ReviewReason;
use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ReceivedPayment extends Model
{
    use BelongsToCompany;

    protected $table = 'received_payments';

    protected $fillable = [
        'company_id',
        'raw_notification_id',
        'receiving_account_id',
        'provider',
        'payer_raw',
        'payer_normalized',
        'amount_cents',
        'applied_amount_cents',
        'available_amount_cents',
        'security_code',
        'payment_date',
        'status',
        'review_reason',
        'debt_id',
        'resolved_by',
        'resolved_at',
    ];

    protected function casts(): array
    {
        return [
            'amount_cents' => 'integer',
            'applied_amount_cents' => 'integer',
            'available_amount_cents' => 'integer',
            'payment_date' => 'datetime',
            'status' => PaymentStatus::class,
            'review_reason' => ReviewReason::class,
            'resolved_at' => 'datetime',
        ];
    }

    public function rawNotification(): BelongsTo
    {
        return $this->belongsTo(RawNotification::class, 'raw_notification_id');
    }

    public function receivingAccount(): BelongsTo
    {
        return $this->belongsTo(ReceivingAccount::class, 'receiving_account_id');
    }

    public function debt(): BelongsTo
    {
        return $this->belongsTo(Debt::class, 'debt_id');
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }

    public function histories(): HasMany
    {
        return $this->hasMany(ReconciliationHistory::class, 'received_payment_id');
    }

    public function applications(): HasMany
    {
        return $this->hasMany(PaymentApplication::class, 'received_payment_id');
    }

    public function tiedDebts(): HasMany
    {
        return $this->hasMany(Debt::class, 'tie_payment_id');
    }
}

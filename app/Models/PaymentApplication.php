<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PaymentApplication extends Model
{
    use BelongsToCompany;

    protected $table = 'payment_applications';

    protected $fillable = [
        'company_id',
        'received_payment_id',
        'debt_id',
        'client_id',
        'applied_amount_cents',
        'type',
        'user_id',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'applied_amount_cents' => 'integer',
        ];
    }

    public function receivedPayment(): BelongsTo
    {
        return $this->belongsTo(ReceivedPayment::class, 'received_payment_id');
    }

    public function debt(): BelongsTo
    {
        return $this->belongsTo(Debt::class, 'debt_id');
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class, 'client_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}

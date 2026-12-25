<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PaymentPromise extends Model
{
    use BelongsToCompany;

    protected $table = 'payment_promises';

    protected $fillable = [
        'company_id',
        'client_id',
        'debt_id',
        'user_id',
        'promised_amount_cents',
        'due_date',
        'status',
        'notes',
        'fulfilled_at',
    ];

    protected function casts(): array
    {
        return [
            'promised_amount_cents' => 'integer',
            'due_date' => 'date',
            'fulfilled_at' => 'datetime',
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

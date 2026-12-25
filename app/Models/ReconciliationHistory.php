<?php

namespace App\Models;

use App\Enums\HistoryAction;
use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReconciliationHistory extends Model
{
    use BelongsToCompany;

    protected $table = 'reconciliation_histories';

    public $timestamps = false;

    protected $fillable = [
        'company_id',
        'received_payment_id',
        'debt_id',
        'user_id',
        'action',
        'reason',
        'previous_state',
        'new_state',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'action' => HistoryAction::class,
            'previous_state' => 'array',
            'new_state' => 'array',
            'created_at' => 'datetime',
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

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PortalVoucher extends Model
{
    use BelongsToCompany;

    protected $table = 'portal_vouchers';

    protected $fillable = [
        'company_id',
        'client_id',
        'debt_id',
        'channel',
        'operation_number',
        'amount_cents',
        'file_path',
        'status',
        'notes',
        'reviewed_by',
        'reviewed_at',
        'rejection_reason',
        'review_note',
    ];

    protected function casts(): array
    {
        return [
            'amount_cents' => 'integer',
            'reviewed_at' => 'datetime',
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

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}

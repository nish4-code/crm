<?php

namespace App\Models;

use App\Enums\NotificationStatus;
use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class RawNotification extends Model
{
    use BelongsToCompany;

    protected $table = 'raw_notifications';

    public $timestamps = false;

    protected $fillable = [
        'company_id',
        'device_id',
        'receiving_account_id',
        'source_app',
        'raw_title',
        'raw_body',
        'raw_payload',
        'dedupe_hash',
        'processing_status',
        'error_detail',
        'received_at',
        'processed_at',
    ];

    protected function casts(): array
    {
        return [
            'raw_payload' => 'array',
            'processing_status' => NotificationStatus::class,
            'received_at' => 'datetime',
            'processed_at' => 'datetime',
        ];
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class, 'device_id');
    }

    public function receivingAccount(): BelongsTo
    {
        return $this->belongsTo(ReceivingAccount::class, 'receiving_account_id');
    }

    public function receivedPayment(): HasOne
    {
        return $this->hasOne(ReceivedPayment::class, 'raw_notification_id');
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Device extends Model
{
    use BelongsToCompany;

    protected $table = 'devices';

    protected $fillable = [
        'company_id',
        'receiving_account_id',
        'name',
        'api_key_hash',
        'api_key_prefix',
        'is_active',
        'last_ping_at',
    ];

    protected $hidden = [
        'api_key_hash',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'last_ping_at' => 'datetime',
        ];
    }

    public function receivingAccount(): BelongsTo
    {
        return $this->belongsTo(ReceivingAccount::class, 'receiving_account_id');
    }

    public function rawNotifications(): HasMany
    {
        return $this->hasMany(RawNotification::class, 'device_id');
    }
}

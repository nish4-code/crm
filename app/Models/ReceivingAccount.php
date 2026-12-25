<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ReceivingAccount extends Model
{
    use BelongsToCompany;

    protected $table = 'receiving_accounts';

    protected $fillable = [
        'company_id',
        'name',
        'provider',
        'identifier',
        'owner_alias',
        'qr_path',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function devices(): HasMany
    {
        return $this->hasMany(Device::class, 'receiving_account_id');
    }

    public function receivedPayments(): HasMany
    {
        return $this->hasMany(ReceivedPayment::class, 'receiving_account_id');
    }
}

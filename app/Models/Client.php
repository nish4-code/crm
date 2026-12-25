<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Client extends Model
{
    use BelongsToCompany;

    protected $table = 'clients';

    protected $fillable = [
        'company_id',
        'full_name',
        'document_number',
        'phone',
        'notes',
        'is_active',
        'credit_balance_cents',
        'portal_token',
        'portal_passcode_hash',
        'portal_passcode_type',
    ];

    protected $hidden = [
        'portal_passcode_hash',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'credit_balance_cents' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Client $client): void {
            if (empty($client->portal_token)) {
                $client->portal_token = Str::random(32);
            }
        });
    }

    public function hasPortalPasscode(): bool
    {
        return ! empty($this->portal_passcode_hash);
    }

    public function aliases(): HasMany
    {
        return $this->hasMany(ClientAlias::class, 'client_id');
    }

    public function debts(): HasMany
    {
        return $this->hasMany(Debt::class, 'client_id');
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class, 'client_id');
    }

    public function collectionActivities(): HasMany
    {
        return $this->hasMany(CollectionActivity::class, 'client_id');
    }

    public function paymentPromises(): HasMany
    {
        return $this->hasMany(PaymentPromise::class, 'client_id');
    }

    public function supportTickets(): HasMany
    {
        return $this->hasMany(SupportTicket::class, 'client_id');
    }

    public function portalVouchers(): HasMany
    {
        return $this->hasMany(PortalVoucher::class, 'client_id');
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Company extends Model
{
    use HasUuids;

    protected $table = 'companies';

    protected $fillable = [
        'name',
        'slug',
        'tax_id',
        'logo_path',
        'portal_color',
        'panel_theme',
        'portal_message',
        'support_whatsapp',
        'saas_plan',
        'device_limit',
        'client_limit',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'device_limit' => 'integer',
            'client_limit' => 'integer',
        ];
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'company_id');
    }

    public function branches(): HasMany
    {
        return $this->hasMany(Branch::class, 'company_id');
    }

    public function clients(): HasMany
    {
        return $this->hasMany(Client::class, 'company_id');
    }

    public function receivingAccounts(): HasMany
    {
        return $this->hasMany(ReceivingAccount::class, 'company_id');
    }

    public function devices(): HasMany
    {
        return $this->hasMany(Device::class, 'company_id');
    }
}

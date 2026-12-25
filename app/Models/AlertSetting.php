<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;

class AlertSetting extends Model
{
    use BelongsToCompany;

    protected $table = 'alert_settings';

    protected $fillable = [
        'company_id',
        'email_enabled',
        'sender_name',
        'sender_email',
        'recipient_user_ids',
        'extra_emails',
        'telegram_enabled',
        'telegram_bot_token',
        'telegram_chat_id',
        'events',
    ];

    protected function casts(): array
    {
        return [
            'email_enabled' => 'boolean',
            'telegram_enabled' => 'boolean',
            'recipient_user_ids' => 'array',
            'extra_emails' => 'array',
            'events' => 'array',
        ];
    }
}

<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WebhookDelivery extends Model
{
    use BelongsToCompany;

    protected $table = 'webhook_deliveries';

    public $timestamps = false;

    protected $fillable = [
        'company_id',
        'webhook_endpoint_id',
        'event',
        'payload',
        'http_status',
        'succeeded',
        'response_body',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'payload' => 'array',
            'http_status' => 'integer',
            'succeeded' => 'boolean',
            'created_at' => 'datetime',
        ];
    }

    public function endpoint(): BelongsTo
    {
        return $this->belongsTo(WebhookEndpoint::class, 'webhook_endpoint_id');
    }
}

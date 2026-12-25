<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private array $tenantTables = [
        'branches',
        'clients',
        'client_aliases',
        'receiving_accounts',
        'devices',
        'plans',
        'subscriptions',
        'raw_notifications',
        'received_payments',
        'debts',
        'payment_applications',
        'reconciliation_histories',
        'debt_adjustments',
        'notification_templates',
        'collection_notifications',
        'collection_rules',
        'payment_promises',
        'portal_vouchers',
        'cash_shifts',
        'cash_movements',
        'collection_activities',
        'support_tickets',
        'alert_settings',
        'webhook_endpoints',
        'webhook_deliveries',
        'company_api_tokens',
        'audit_events',
    ];

    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        foreach ($this->tenantTables as $tableName) {
            DB::statement("alter table {$tableName} enable row level security");
            DB::statement("drop policy if exists rls_company_isolation on {$tableName}");
            DB::statement(
                "create policy rls_company_isolation on {$tableName} using (coalesce(nullif(current_setting('app.current_company_id', true), '')::uuid, company_id) = company_id)"
            );
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        foreach (array_reverse($this->tenantTables) as $tableName) {
            DB::statement("drop policy if exists rls_company_isolation on {$tableName}");
            DB::statement("alter table {$tableName} disable row level security");
        }
    }
};

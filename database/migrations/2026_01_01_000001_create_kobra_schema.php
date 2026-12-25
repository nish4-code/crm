<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('clients', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('full_name', 180);
            $table->string('document_number', 20)->nullable();
            $table->string('phone', 20)->nullable();
            $table->text('notes')->nullable();
            $table->boolean('is_active')->default(true);
            $table->bigInteger('credit_balance_cents')->default(0);
            $table->string('portal_token', 64)->nullable()->unique();
            $table->timestampsTz();
            $table->index(['company_id', 'full_name'], 'idx_clients_company_name');
            $table->index(['company_id', 'document_number'], 'idx_clients_company_doc');
        });

        Schema::create('client_aliases', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('client_id')->constrained('clients')->cascadeOnDelete();
            $table->string('raw_alias', 150);
            $table->string('normalized_alias', 150);
            $table->string('source', 20)->default('manual');
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
            $table->unique(['company_id', 'client_id', 'normalized_alias'], 'uq_client_aliases_per_client');
            $table->index(['company_id', 'normalized_alias'], 'idx_client_aliases_lookup');
        });

        Schema::create('receiving_accounts', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('name', 120);
            $table->string('provider', 30)->default('yape');
            $table->string('identifier', 60);
            $table->string('owner_alias', 150)->nullable();
            $table->string('qr_path', 255)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestampsTz();
            $table->index(['company_id', 'is_active'], 'idx_receiving_accounts_company');
        });

        Schema::create('devices', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('receiving_account_id')->constrained('receiving_accounts')->restrictOnDelete();
            $table->string('name', 120);
            $table->char('api_key_hash', 64)->unique();
            $table->string('api_key_prefix', 12);
            $table->boolean('is_active')->default(true);
            $table->timestampTz('last_ping_at')->nullable();
            $table->timestampsTz();
            $table->index(['company_id', 'is_active'], 'idx_devices_company');
        });

        Schema::create('plans', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('name', 140);
            $table->text('description')->nullable();
            $table->bigInteger('amount_cents');
            $table->string('billing_cycle', 20)->default('monthly');
            $table->unsignedSmallInteger('default_due_day')->default(10);
            $table->bigInteger('daily_late_fee_cents')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestampsTz();
            $table->index(['company_id', 'is_active'], 'idx_plans_company');
        });

        Schema::create('subscriptions', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('client_id')->constrained('clients')->restrictOnDelete();
            $table->foreignUuid('plan_id')->constrained('plans')->restrictOnDelete();
            $table->string('status', 20)->default('active');
            $table->date('start_date');
            $table->date('next_due_date');
            $table->bigInteger('custom_amount_cents')->nullable();
            $table->unsignedSmallInteger('due_day')->default(10);
            $table->string('last_generated_period', 20)->nullable();
            $table->timestampsTz();
            $table->index(['company_id', 'status', 'next_due_date'], 'idx_subscriptions_cycle');
        });

        Schema::create('raw_notifications', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('device_id')->constrained('devices')->restrictOnDelete();
            $table->foreignUuid('receiving_account_id')->constrained('receiving_accounts')->restrictOnDelete();
            $table->string('source_app', 120);
            $table->text('raw_title');
            $table->text('raw_body');
            $table->jsonb('raw_payload');
            $table->char('dedupe_hash', 64);
            $table->string('processing_status', 30)->default('received');
            $table->text('error_detail')->nullable();
            $table->timestampTz('received_at')->useCurrent();
            $table->timestampTz('processed_at')->nullable();
            $table->unique(['company_id', 'dedupe_hash'], 'uq_raw_notifications_dedupe');
            $table->index(['company_id', 'processing_status', 'received_at'], 'idx_raw_notifications_status');
        });

        Schema::create('received_payments', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('raw_notification_id')->unique()->constrained('raw_notifications')->restrictOnDelete();
            $table->foreignUuid('receiving_account_id')->constrained('receiving_accounts')->restrictOnDelete();
            $table->string('provider', 30)->default('yape');
            $table->string('payer_raw', 150)->nullable();
            $table->string('payer_normalized', 150)->nullable();
            $table->bigInteger('amount_cents')->nullable();
            $table->bigInteger('applied_amount_cents')->default(0);
            $table->bigInteger('available_amount_cents')->default(0);
            $table->string('security_code', 20)->nullable();
            $table->timestampTz('payment_date');
            $table->string('status', 30)->default('in_review');
            $table->string('review_reason', 40)->nullable();
            $table->uuid('debt_id')->nullable();
            $table->foreignUuid('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('resolved_at')->nullable();
            $table->timestampsTz();
            $table->index(['company_id', 'status', 'payment_date'], 'idx_payments_review');
            $table->index(
                ['company_id', 'receiving_account_id', 'payer_normalized', 'amount_cents', 'payment_date'],
                'idx_payments_duplicate_check'
            );
        });

        Schema::create('debts', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('client_id')->constrained('clients')->restrictOnDelete();
            $table->foreignUuid('subscription_id')->nullable()->constrained('subscriptions')->nullOnDelete();
            $table->foreignUuid('collector_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('concept', 180);
            $table->bigInteger('amount_cents');
            $table->bigInteger('paid_amount_cents')->default(0);
            $table->bigInteger('pending_balance_cents')->default(0);
            $table->date('due_date');
            $table->string('status', 30)->default('pending');
            $table->foreignUuid('assigned_payment_id')->nullable()->unique()->constrained('received_payments')->nullOnDelete();
            $table->foreignUuid('tie_payment_id')->nullable()->constrained('received_payments')->nullOnDelete();
            $table->timestampTz('paid_at')->nullable();
            $table->timestampsTz();
            $table->index(['company_id', 'status', 'amount_cents'], 'idx_debts_matching');
            $table->index(['company_id', 'client_id', 'status'], 'idx_debts_client');
            $table->index(['company_id', 'collector_id', 'status'], 'idx_debts_collector');
            $table->index(['company_id', 'status', 'due_date'], 'idx_debts_due_date');
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('alter table debts add constraint chk_debts_positive_amount check (amount_cents > 0)');
            Schema::table('received_payments', function (Blueprint $table): void {
                $table->foreign('debt_id', 'fk_payments_debt')->references('id')->on('debts')->nullOnDelete();
            });
        }

        Schema::create('payment_applications', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('received_payment_id')->constrained('received_payments')->cascadeOnDelete();
            $table->foreignUuid('debt_id')->nullable()->constrained('debts')->nullOnDelete();
            $table->foreignUuid('client_id')->nullable()->constrained('clients')->nullOnDelete();
            $table->bigInteger('applied_amount_cents');
            $table->string('type', 30)->default('application');
            $table->foreignUuid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('notes')->nullable();
            $table->timestampsTz();
            $table->index(['company_id', 'received_payment_id'], 'idx_payment_applications_payment');
            $table->index(['company_id', 'debt_id'], 'idx_payment_applications_debt');
        });

        Schema::create('reconciliation_histories', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('received_payment_id')->constrained('received_payments')->cascadeOnDelete();
            $table->foreignUuid('debt_id')->nullable()->constrained('debts')->nullOnDelete();
            $table->foreignUuid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 40);
            $table->text('reason')->nullable();
            $table->jsonb('previous_state');
            $table->jsonb('new_state');
            $table->timestampTz('created_at')->useCurrent();
            $table->index(['company_id', 'received_payment_id', 'created_at'], 'idx_reconciliation_history_payment');
        });

        Schema::create('debt_adjustments', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('debt_id')->constrained('debts')->cascadeOnDelete();
            $table->foreignUuid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('type', 20);
            $table->bigInteger('amount_cents');
            $table->string('reason', 220);
            $table->timestampsTz();
            $table->index(['company_id', 'debt_id'], 'idx_debt_adjustments_debt');
        });

        Schema::create('notification_templates', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('name', 120);
            $table->string('channel', 20)->default('whatsapp');
            $table->string('event', 30)->default('pre_due_reminder');
            $table->string('subject', 160)->nullable();
            $table->text('body');
            $table->boolean('is_active')->default(true);
            $table->timestampsTz();
            $table->index(['company_id', 'channel', 'is_active'], 'idx_notification_templates_company');
        });

        Schema::create('collection_notifications', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('client_id')->constrained('clients')->cascadeOnDelete();
            $table->foreignUuid('debt_id')->nullable()->constrained('debts')->nullOnDelete();
            $table->string('channel', 20);
            $table->string('destination', 120);
            $table->text('message');
            $table->string('status', 20)->default('sent');
            $table->text('provider_response')->nullable();
            $table->timestampTz('sent_at')->nullable();
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
            $table->index(['company_id', 'created_at'], 'idx_collection_notifications_company');
        });

        Schema::create('collection_rules', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('name', 120);
            $table->integer('relative_days');
            $table->string('action', 40)->default('notify_whatsapp');
            $table->string('channel', 20)->default('whatsapp');
            $table->text('message_template')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestampsTz();
            $table->index(['company_id', 'is_active'], 'idx_collection_rules_company');
        });

        Schema::create('payment_promises', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('client_id')->constrained('clients')->cascadeOnDelete();
            $table->foreignUuid('debt_id')->constrained('debts')->cascadeOnDelete();
            $table->foreignUuid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->bigInteger('promised_amount_cents');
            $table->date('due_date');
            $table->string('status', 20)->default('active');
            $table->text('notes')->nullable();
            $table->timestampTz('fulfilled_at')->nullable();
            $table->timestampsTz();
            $table->index(['company_id', 'status', 'due_date'], 'idx_payment_promises_company_status');
        });

        Schema::create('portal_vouchers', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('client_id')->constrained('clients')->cascadeOnDelete();
            $table->foreignUuid('debt_id')->nullable()->constrained('debts')->nullOnDelete();
            $table->string('channel', 30);
            $table->string('operation_number', 60)->nullable();
            $table->bigInteger('amount_cents');
            $table->string('file_path', 255)->nullable();
            $table->string('status', 20)->default('pending');
            $table->text('notes')->nullable();
            $table->foreignUuid('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('reviewed_at')->nullable();
            $table->string('rejection_reason', 220)->nullable();
            $table->timestampsTz();
            $table->index(['company_id', 'status', 'created_at'], 'idx_portal_vouchers_company');
        });

        Schema::create('cash_shifts', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->foreignUuid('user_id')->constrained('users')->restrictOnDelete();
            $table->string('status', 20)->default('open');
            $table->bigInteger('opening_amount_cents')->default(0);
            $table->bigInteger('expected_cash_cents')->default(0);
            $table->bigInteger('counted_cash_cents')->nullable();
            $table->bigInteger('difference_cents')->nullable();
            $table->bigInteger('digital_reconciled_cents')->default(0);
            $table->text('notes')->nullable();
            $table->timestampTz('opened_at')->useCurrent();
            $table->timestampTz('closed_at')->nullable();
            $table->timestampsTz();
            $table->index(['company_id', 'status', 'opened_at'], 'idx_cash_shifts_company');
        });

        Schema::create('cash_movements', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('cash_shift_id')->nullable()->constrained('cash_shifts')->nullOnDelete();
            $table->foreignUuid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('type', 20)->default('expense');
            $table->string('category', 40)->default('operating_expense');
            $table->bigInteger('amount_cents');
            $table->string('description', 220);
            $table->string('receipt_reference', 80)->nullable();
            $table->timestampTz('occurred_at')->useCurrent();
            $table->timestampsTz();
            $table->index(['company_id', 'cash_shift_id', 'type'], 'idx_cash_movements_shift');
        });

        Schema::create('collection_activities', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('client_id')->constrained('clients')->cascadeOnDelete();
            $table->foreignUuid('debt_id')->nullable()->constrained('debts')->nullOnDelete();
            $table->foreignUuid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('channel', 25)->default('call');
            $table->string('outcome', 30)->default('contacted');
            $table->text('summary');
            $table->date('next_followup_at')->nullable();
            $table->timestampsTz();
            $table->index(['company_id', 'client_id', 'created_at'], 'idx_collection_activities_client');
        });

        Schema::create('support_tickets', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('client_id')->constrained('clients')->cascadeOnDelete();
            $table->foreignUuid('debt_id')->nullable()->constrained('debts')->nullOnDelete();
            $table->foreignUuid('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('subject', 160);
            $table->text('description');
            $table->string('priority', 20)->default('medium');
            $table->string('status', 20)->default('open');
            $table->timestampTz('resolved_at')->nullable();
            $table->timestampsTz();
            $table->index(['company_id', 'status', 'priority'], 'idx_support_tickets_company_status');
        });

        Schema::create('alert_settings', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->unique()->constrained('companies')->restrictOnDelete();
            $table->boolean('email_enabled')->default(false);
            $table->string('sender_name', 120)->nullable();
            $table->string('sender_email', 150)->nullable();
            $table->jsonb('recipient_user_ids')->nullable();
            $table->jsonb('extra_emails')->nullable();
            $table->boolean('telegram_enabled')->default(false);
            $table->string('telegram_bot_token', 180)->nullable();
            $table->string('telegram_chat_id', 80)->nullable();
            $table->jsonb('events')->nullable();
            $table->timestampsTz();
        });

        Schema::create('webhook_endpoints', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('name', 120);
            $table->string('url', 255);
            $table->string('hmac_secret', 80);
            $table->jsonb('events');
            $table->boolean('is_active')->default(true);
            $table->timestampTz('last_sent_at')->nullable();
            $table->unsignedSmallInteger('last_http_status')->nullable();
            $table->timestampsTz();
            $table->index(['company_id', 'is_active'], 'idx_webhooks_company');
        });

        Schema::create('webhook_deliveries', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('webhook_endpoint_id')->constrained('webhook_endpoints')->cascadeOnDelete();
            $table->string('event', 60);
            $table->jsonb('payload');
            $table->unsignedSmallInteger('http_status')->nullable();
            $table->boolean('succeeded')->default(false);
            $table->text('response_body')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->index(['company_id', 'created_at'], 'idx_webhook_deliveries_company');
        });

        Schema::create('company_api_tokens', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('name', 120);
            $table->char('token_hash', 64)->unique();
            $table->string('token_prefix', 14);
            $table->jsonb('abilities');
            $table->boolean('is_active')->default(true);
            $table->timestampTz('last_used_at')->nullable();
            $table->timestampsTz();
            $table->index(['company_id', 'is_active'], 'idx_company_api_tokens_company');
        });

        Schema::create('audit_events', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('event', 80);
            $table->string('entity_type', 80)->nullable();
            $table->uuid('entity_id')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->jsonb('metadata')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->index(['company_id', 'created_at'], 'idx_audit_events_company_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_events');
        Schema::dropIfExists('company_api_tokens');
        Schema::dropIfExists('webhook_deliveries');
        Schema::dropIfExists('webhook_endpoints');
        Schema::dropIfExists('alert_settings');
        Schema::dropIfExists('support_tickets');
        Schema::dropIfExists('collection_activities');
        Schema::dropIfExists('cash_movements');
        Schema::dropIfExists('cash_shifts');
        Schema::dropIfExists('portal_vouchers');
        Schema::dropIfExists('payment_promises');
        Schema::dropIfExists('collection_rules');
        Schema::dropIfExists('collection_notifications');
        Schema::dropIfExists('notification_templates');
        Schema::dropIfExists('debt_adjustments');
        Schema::dropIfExists('reconciliation_histories');
        Schema::dropIfExists('payment_applications');

        if (DB::getDriverName() === 'pgsql') {
            Schema::table('received_payments', function (Blueprint $table): void {
                $table->dropForeign('fk_payments_debt');
            });
        }

        Schema::dropIfExists('debts');
        Schema::dropIfExists('received_payments');
        Schema::dropIfExists('raw_notifications');
        Schema::dropIfExists('subscriptions');
        Schema::dropIfExists('plans');
        Schema::dropIfExists('devices');
        Schema::dropIfExists('receiving_accounts');
        Schema::dropIfExists('client_aliases');
        Schema::dropIfExists('clients');
    }
};

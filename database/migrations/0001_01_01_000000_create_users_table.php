<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('companies', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('name', 150);
            $table->string('slug', 100)->unique();
            $table->string('tax_id', 20)->nullable();
            $table->string('logo_path', 255)->nullable();
            $table->string('portal_color', 20)->default('#09090b');
            $table->string('portal_message', 300)->nullable();
            $table->string('support_whatsapp', 30)->nullable();
            $table->string('saas_plan', 30)->default('enterprise');
            $table->unsignedInteger('device_limit')->default(20);
            $table->unsignedInteger('client_limit')->default(50000);
            $table->boolean('is_active')->default(true);
            $table->timestampsTz();
        });

        Schema::create('branches', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->string('name', 120);
            $table->string('code', 30);
            $table->string('address', 220)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestampsTz();
            $table->unique(['company_id', 'code'], 'uq_branches_company_code');
        });

        Schema::create('users', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignUuid('branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->string('name', 150);
            $table->string('email', 150)->unique();
            $table->string('password', 255);
            $table->string('role', 20)->default('operator');
            $table->boolean('is_active')->default(true);
            $table->string('table_density', 20)->default('comfortable');
            $table->timestampTz('notifications_read_at')->nullable();
            $table->rememberToken();
            $table->timestampsTz();
            $table->index('company_id', 'idx_users_company');
        });

        Schema::create('password_reset_tokens', function (Blueprint $table): void {
            $table->string('email')->primary();
            $table->string('token');
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('sessions', function (Blueprint $table): void {
            $table->string('id')->primary();
            $table->foreignUuid('user_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sessions');
        Schema::dropIfExists('password_reset_tokens');
        Schema::dropIfExists('users');
        Schema::dropIfExists('branches');
        Schema::dropIfExists('companies');
    }
};

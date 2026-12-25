<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('api_tokens_empresa', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->string('nombre', 120);
            $table->char('token_hash', 64)->unique();
            $table->string('token_prefix', 14);
            $table->jsonb('permisos');
            $table->boolean('activo')->default(true);
            $table->timestampTz('ultimo_uso_at')->nullable();
            $table->timestampsTz();
            $table->index(['empresa_id', 'activo'], 'idx_api_tokens_empresa');
        });

        Schema::create('turnos_caja', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('sucursal_id')->nullable()->constrained('sucursales')->nullOnDelete();
            $table->foreignUuid('usuario_id')->constrained('users')->restrictOnDelete();
            $table->string('estado', 20)->default('abierto');
            $table->bigInteger('monto_inicial_cents')->default(0);
            $table->bigInteger('efectivo_esperado_cents')->default(0);
            $table->bigInteger('efectivo_contado_cents')->nullable();
            $table->bigInteger('diferencia_cents')->nullable();
            $table->bigInteger('digital_conciliado_cents')->default(0);
            $table->text('observaciones')->nullable();
            $table->timestampTz('abierto_at')->useCurrent();
            $table->timestampTz('cerrado_at')->nullable();
            $table->timestampsTz();
            $table->index(['empresa_id', 'estado', 'abierto_at'], 'idx_turnos_caja_empresa');
        });

        Schema::create('reglas_cobranza', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->string('nombre', 120);
            $table->integer('dias_relativos');
            $table->string('accion', 40)->default('notificar_whatsapp');
            $table->string('canal', 20)->default('whatsapp');
            $table->text('mensaje_plantilla')->nullable();
            $table->boolean('activo')->default(true);
            $table->timestampsTz();
            $table->index(['empresa_id', 'activo'], 'idx_reglas_cobranza_empresa');
        });

        Schema::create('vouchers_portal', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('cliente_id')->constrained('clientes')->cascadeOnDelete();
            $table->foreignUuid('deuda_id')->nullable()->constrained('deudas')->nullOnDelete();
            $table->string('canal', 30);
            $table->string('numero_operacion', 60)->nullable();
            $table->bigInteger('monto_cents');
            $table->string('archivo_path', 255)->nullable();
            $table->string('estado', 20)->default('pendiente');
            $table->text('notas')->nullable();
            $table->timestampsTz();
            $table->index(['empresa_id', 'estado', 'created_at'], 'idx_vouchers_portal_empresa');
        });

        if (DB::getDriverName() === 'pgsql') {
            $tables = ['api_tokens_empresa', 'turnos_caja', 'reglas_cobranza', 'vouchers_portal'];
            foreach ($tables as $tableName) {
                DB::statement("alter table {$tableName} enable row level security");
                DB::statement("drop policy if exists rls_empresa_isolation on {$tableName}");
                DB::statement(
                    "create policy rls_empresa_isolation on {$tableName} using (coalesce(nullif(current_setting('app.empresa_id', true), '')::uuid, empresa_id) = empresa_id)"
                );
            }
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            $tables = ['vouchers_portal', 'reglas_cobranza', 'turnos_caja', 'api_tokens_empresa'];
            foreach ($tables as $tableName) {
                DB::statement("drop policy if exists rls_empresa_isolation on {$tableName}");
                DB::statement("alter table {$tableName} disable row level security");
            }
        }

        Schema::dropIfExists('vouchers_portal');
        Schema::dropIfExists('reglas_cobranza');
        Schema::dropIfExists('turnos_caja');
        Schema::dropIfExists('api_tokens_empresa');
    }
};

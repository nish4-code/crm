<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('clientes', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->string('nombre_completo', 180);
            $table->string('documento', 20)->nullable();
            $table->string('telefono', 20)->nullable();
            $table->text('notas')->nullable();
            $table->boolean('activo')->default(true);
            $table->timestampsTz();
            $table->index(['empresa_id', 'nombre_completo'], 'idx_clientes_empresa_nombre');
            $table->index(['empresa_id', 'documento'], 'idx_clientes_empresa_doc');
        });

        Schema::create('cliente_alias', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('cliente_id')->constrained('clientes')->cascadeOnDelete();
            $table->string('alias_original', 150);
            $table->string('alias_normalizado', 150);
            $table->string('origen', 20)->default('manual');
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
            $table->unique(['empresa_id', 'cliente_id', 'alias_normalizado'], 'uq_cliente_alias_por_cliente');
            $table->index(['empresa_id', 'alias_normalizado'], 'idx_cliente_alias_lookup');
        });

        Schema::create('cuentas_receptoras', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->string('nombre', 120);
            $table->string('proveedor', 30)->default('yape');
            $table->string('identificador', 60);
            $table->string('titular_alias_propio', 150)->nullable();
            $table->boolean('activo')->default(true);
            $table->timestampsTz();
            $table->index(['empresa_id', 'activo'], 'idx_cuentas_empresa');
        });

        Schema::create('dispositivos', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('cuenta_receptora_id')->constrained('cuentas_receptoras')->restrictOnDelete();
            $table->string('nombre', 120);
            $table->char('api_key_hash', 64)->unique();
            $table->string('api_key_prefix', 12);
            $table->boolean('activo')->default(true);
            $table->timestampTz('ultimo_ping_at')->nullable();
            $table->timestampsTz();
            $table->index(['empresa_id', 'activo'], 'idx_dispositivos_empresa');
        });

        Schema::create('avisos_crudos', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('dispositivo_id')->constrained('dispositivos')->restrictOnDelete();
            $table->foreignUuid('cuenta_receptora_id')->constrained('cuentas_receptoras')->restrictOnDelete();
            $table->string('app_origen', 120);
            $table->text('titulo_raw');
            $table->text('cuerpo_raw');
            $table->jsonb('payload_raw');
            $table->char('hash_dedupe', 64);
            $table->string('estado_proceso', 30)->default('recibido');
            $table->text('error_detalle')->nullable();
            $table->timestampTz('recibido_at')->useCurrent();
            $table->timestampTz('procesado_at')->nullable();
            $table->unique(['empresa_id', 'hash_dedupe'], 'uq_avisos_dedupe');
            $table->index(['empresa_id', 'estado_proceso', 'recibido_at'], 'idx_avisos_estado');
        });

        Schema::create('pagos_recibidos', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('aviso_crudo_id')->unique()->constrained('avisos_crudos')->restrictOnDelete();
            $table->foreignUuid('cuenta_receptora_id')->constrained('cuentas_receptoras')->restrictOnDelete();
            $table->string('proveedor', 30)->default('yape');
            $table->string('pagador_raw', 150)->nullable();
            $table->string('pagador_normalizado', 150)->nullable();
            $table->bigInteger('monto_cents')->nullable();
            $table->string('codigo_seguridad', 20)->nullable();
            $table->timestampTz('fecha_pago');
            $table->string('estado', 30)->default('en_revision');
            $table->string('motivo_revision', 40)->nullable();
            $table->uuid('deuda_id')->nullable();
            $table->foreignUuid('resuelto_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('resuelto_at')->nullable();
            $table->timestampsTz();
            $table->index(['empresa_id', 'estado', 'fecha_pago'], 'idx_pagos_revision');
            $table->index(
                ['empresa_id', 'cuenta_receptora_id', 'pagador_normalizado', 'monto_cents', 'fecha_pago'],
                'idx_pagos_duplicado_check'
            );
        });

        Schema::create('deudas', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('cliente_id')->constrained('clientes')->restrictOnDelete();
            $table->string('concepto', 180);
            $table->bigInteger('monto_cents');
            $table->date('vencimiento');
            $table->string('estado', 30)->default('pendiente');
            $table->foreignUuid('pago_asignado_id')->nullable()->unique()->constrained('pagos_recibidos')->nullOnDelete();
            $table->foreignUuid('empate_pago_id')->nullable()->constrained('pagos_recibidos')->nullOnDelete();
            $table->timestampTz('pagada_at')->nullable();
            $table->timestampsTz();
            $table->index(['empresa_id', 'estado', 'monto_cents'], 'idx_deudas_matching');
            $table->index(['empresa_id', 'cliente_id', 'estado'], 'idx_deudas_cliente');
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('alter table deudas add constraint chk_deudas_monto_positivo check (monto_cents > 0)');
            Schema::table('pagos_recibidos', function (Blueprint $table): void {
                $table->foreign('deuda_id', 'fk_pagos_deuda')->references('id')->on('deudas')->nullOnDelete();
            });
        }

        Schema::create('conciliacion_historial', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('pago_recibido_id')->constrained('pagos_recibidos')->cascadeOnDelete();
            $table->foreignUuid('deuda_id')->nullable()->constrained('deudas')->nullOnDelete();
            $table->foreignUuid('usuario_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('accion', 40);
            $table->text('motivo')->nullable();
            $table->jsonb('estado_anterior');
            $table->jsonb('estado_nuevo');
            $table->timestampTz('created_at')->useCurrent();
            $table->index(['empresa_id', 'pago_recibido_id', 'created_at'], 'idx_historial_pago');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('conciliacion_historial');

        if (DB::getDriverName() === 'pgsql') {
            Schema::table('pagos_recibidos', function (Blueprint $table): void {
                $table->dropForeign('fk_pagos_deuda');
            });
        }

        Schema::dropIfExists('deudas');
        Schema::dropIfExists('pagos_recibidos');
        Schema::dropIfExists('avisos_crudos');
        Schema::dropIfExists('dispositivos');
        Schema::dropIfExists('cuentas_receptoras');
        Schema::dropIfExists('cliente_alias');
        Schema::dropIfExists('clientes');
    }
};

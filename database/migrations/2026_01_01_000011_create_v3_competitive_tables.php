<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vouchers_portal', function (Blueprint $table): void {
            $table->foreignUuid('revisado_por')->nullable()->after('notas')->constrained('users')->nullOnDelete();
            $table->timestampTz('revisado_at')->nullable()->after('revisado_por');
            $table->string('motivo_rechazo', 220)->nullable()->after('revisado_at');
        });

        Schema::table('deudas', function (Blueprint $table): void {
            $table->foreignUuid('cobrador_id')->nullable()->after('suscripcion_id')->constrained('users')->nullOnDelete();
            $table->index(['empresa_id', 'cobrador_id', 'estado'], 'idx_deudas_cobrador');
        });

        Schema::create('promesas_pago', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('cliente_id')->constrained('clientes')->cascadeOnDelete();
            $table->foreignUuid('deuda_id')->constrained('deudas')->cascadeOnDelete();
            $table->foreignUuid('usuario_id')->nullable()->constrained('users')->nullOnDelete();
            $table->bigInteger('monto_prometido_cents');
            $table->date('fecha_limite');
            $table->string('estado', 20)->default('vigente');
            $table->text('notas')->nullable();
            $table->timestampTz('cumplida_at')->nullable();
            $table->timestampsTz();
            $table->index(['empresa_id', 'estado', 'fecha_limite'], 'idx_promesas_empresa_estado');
        });

        Schema::create('movimientos_caja', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('turno_caja_id')->nullable()->constrained('turnos_caja')->nullOnDelete();
            $table->foreignUuid('usuario_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('tipo', 20)->default('egreso');
            $table->string('categoria', 40)->default('gasto_operativo');
            $table->bigInteger('monto_cents');
            $table->string('descripcion', 220);
            $table->string('comprobante_ref', 80)->nullable();
            $table->timestampTz('fecha_movimiento')->useCurrent();
            $table->timestampsTz();
            $table->index(['empresa_id', 'turno_caja_id', 'tipo'], 'idx_movimientos_caja_turno');
        });

        Schema::create('deuda_ajustes', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('deuda_id')->constrained('deudas')->cascadeOnDelete();
            $table->foreignUuid('usuario_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('tipo', 20);
            $table->bigInteger('monto_cents');
            $table->string('motivo', 220);
            $table->timestampsTz();
            $table->index(['empresa_id', 'deuda_id'], 'idx_deuda_ajustes_deuda');
        });

        Schema::create('gestiones_cobranza', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('cliente_id')->constrained('clientes')->cascadeOnDelete();
            $table->foreignUuid('deuda_id')->nullable()->constrained('deudas')->nullOnDelete();
            $table->foreignUuid('usuario_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('canal', 25)->default('llamada');
            $table->string('resultado', 30)->default('contactado');
            $table->text('resumen');
            $table->date('proximo_contacto_at')->nullable();
            $table->timestampsTz();
            $table->index(['empresa_id', 'cliente_id', 'created_at'], 'idx_gestiones_cliente');
        });

        Schema::create('tickets_soporte', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('cliente_id')->constrained('clientes')->cascadeOnDelete();
            $table->foreignUuid('deuda_id')->nullable()->constrained('deudas')->nullOnDelete();
            $table->foreignUuid('asignado_a')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUuid('creado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->string('asunto', 160);
            $table->text('descripcion');
            $table->string('prioridad', 20)->default('media');
            $table->string('estado', 20)->default('abierto');
            $table->timestampTz('resuelto_at')->nullable();
            $table->timestampsTz();
            $table->index(['empresa_id', 'estado', 'prioridad'], 'idx_tickets_empresa_estado');
        });

        if (DB::getDriverName() === 'pgsql') {
            $tables = [
                'promesas_pago',
                'movimientos_caja',
                'deuda_ajustes',
                'gestiones_cobranza',
                'tickets_soporte',
            ];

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
            $tables = [
                'tickets_soporte',
                'gestiones_cobranza',
                'deuda_ajustes',
                'movimientos_caja',
                'promesas_pago',
            ];

            foreach ($tables as $tableName) {
                DB::statement("drop policy if exists rls_empresa_isolation on {$tableName}");
                DB::statement("alter table {$tableName} disable row level security");
            }
        }

        Schema::dropIfExists('tickets_soporte');
        Schema::dropIfExists('gestiones_cobranza');
        Schema::dropIfExists('deuda_ajustes');
        Schema::dropIfExists('movimientos_caja');
        Schema::dropIfExists('promesas_pago');

        Schema::table('deudas', function (Blueprint $table): void {
            $table->dropIndex('idx_deudas_cobrador');
            $table->dropConstrainedForeignId('cobrador_id');
        });

        Schema::table('vouchers_portal', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('revisado_por');
            $table->dropColumn(['revisado_at', 'motivo_rechazo']);
        });
    }
};

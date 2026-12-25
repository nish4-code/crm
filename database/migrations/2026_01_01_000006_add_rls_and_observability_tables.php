<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('auditoria_eventos', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('usuario_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('evento', 80);
            $table->string('entidad_tipo', 80)->nullable();
            $table->uuid('entidad_id')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->jsonb('metadata')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->index(['empresa_id', 'created_at'], 'idx_auditoria_empresa_fecha');
        });

        if (DB::getDriverName() === 'pgsql') {
            $tables = [
                'clientes',
                'cliente_alias',
                'cuentas_receptoras',
                'dispositivos',
                'avisos_crudos',
                'pagos_recibidos',
                'deudas',
                'pago_aplicaciones',
                'conciliacion_historial',
                'planes',
                'suscripciones',
                'comprobantes_electronicos',
                'webhook_endpoints',
                'auditoria_eventos',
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
                'clientes',
                'cliente_alias',
                'cuentas_receptoras',
                'dispositivos',
                'avisos_crudos',
                'pagos_recibidos',
                'deudas',
                'pago_aplicaciones',
                'conciliacion_historial',
                'planes',
                'suscripciones',
                'comprobantes_electronicos',
                'webhook_endpoints',
                'auditoria_eventos',
            ];

            foreach ($tables as $tableName) {
                DB::statement("drop policy if exists rls_empresa_isolation on {$tableName}");
                DB::statement("alter table {$tableName} disable row level security");
            }
        }

        Schema::dropIfExists('auditoria_eventos');
    }
};

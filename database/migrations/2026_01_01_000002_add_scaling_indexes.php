<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('deudas', function (Blueprint $table): void {
            $table->index(['empresa_id', 'estado', 'vencimiento'], 'idx_deudas_empresa_estado_venc');
            $table->index(['empresa_id', 'vencimiento'], 'idx_deudas_empresa_venc');
        });

        Schema::table('pagos_recibidos', function (Blueprint $table): void {
            $table->index(
                ['empresa_id', 'cuenta_receptora_id', 'estado', 'fecha_pago'],
                'idx_pagos_empresa_cuenta_estado_fecha'
            );
            $table->index(['empresa_id', 'resuelto_at'], 'idx_pagos_empresa_resuelto');
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('create extension if not exists pg_trgm');
            DB::statement('create index if not exists idx_clientes_nombre_trgm on clientes using gin (nombre_completo gin_trgm_ops)');
            DB::statement('create index if not exists idx_cliente_alias_trgm on cliente_alias using gin (alias_normalizado gin_trgm_ops)');
            DB::statement('create index if not exists idx_clientes_empresa_lower_nombre on clientes (empresa_id, lower(nombre_completo))');
            DB::statement("create index if not exists idx_pagos_en_revision_parcial on pagos_recibidos (empresa_id, fecha_pago desc) where estado = 'en_revision'");
            DB::statement("create index if not exists idx_deudas_abiertas_parcial on deudas (empresa_id, vencimiento) where estado in ('pendiente', 'en_verificacion')");
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('drop index if exists idx_deudas_abiertas_parcial');
            DB::statement('drop index if exists idx_pagos_en_revision_parcial');
            DB::statement('drop index if exists idx_clientes_empresa_lower_nombre');
            DB::statement('drop index if exists idx_cliente_alias_trgm');
            DB::statement('drop index if exists idx_clientes_nombre_trgm');
        }

        Schema::table('pagos_recibidos', function (Blueprint $table): void {
            $table->dropIndex('idx_pagos_empresa_cuenta_estado_fecha');
            $table->dropIndex('idx_pagos_empresa_resuelto');
        });

        Schema::table('deudas', function (Blueprint $table): void {
            $table->dropIndex('idx_deudas_empresa_estado_venc');
            $table->dropIndex('idx_deudas_empresa_venc');
        });
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('clientes', function (Blueprint $table): void {
            $table->bigInteger('saldo_favor_cents')->default(0)->after('activo');
            $table->string('portal_token', 64)->nullable()->unique()->after('saldo_favor_cents');
        });

        Schema::table('deudas', function (Blueprint $table): void {
            $table->bigInteger('monto_pagado_cents')->default(0)->after('monto_cents');
            $table->bigInteger('saldo_pendiente_cents')->default(0)->after('monto_pagado_cents');
        });

        DB::table('deudas')->where('estado', 'pagada')->update([
            'monto_pagado_cents' => DB::raw('monto_cents'),
            'saldo_pendiente_cents' => 0,
        ]);

        DB::table('deudas')->where('estado', '!=', 'pagada')->update([
            'monto_pagado_cents' => 0,
            'saldo_pendiente_cents' => DB::raw('monto_cents'),
        ]);

        Schema::table('pagos_recibidos', function (Blueprint $table): void {
            $table->bigInteger('monto_aplicado_cents')->default(0)->after('monto_cents');
            $table->bigInteger('monto_disponible_cents')->default(0)->after('monto_aplicado_cents');
        });

        DB::table('pagos_recibidos')
            ->whereIn('estado', ['auto_conciliado', 'asignado'])
            ->update([
                'monto_aplicado_cents' => DB::raw('coalesce(monto_cents, 0)'),
                'monto_disponible_cents' => 0,
            ]);

        DB::table('pagos_recibidos')
            ->whereNotIn('estado', ['auto_conciliado', 'asignado'])
            ->update([
                'monto_aplicado_cents' => 0,
                'monto_disponible_cents' => DB::raw('coalesce(monto_cents, 0)'),
            ]);

        Schema::create('pago_aplicaciones', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('pago_recibido_id')->constrained('pagos_recibidos')->cascadeOnDelete();
            $table->foreignUuid('deuda_id')->nullable()->constrained('deudas')->nullOnDelete();
            $table->foreignUuid('cliente_id')->nullable()->constrained('clientes')->nullOnDelete();
            $table->bigInteger('monto_aplicado_cents');
            $table->string('tipo', 30)->default('aplicacion');
            $table->foreignUuid('usuario_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('notas')->nullable();
            $table->timestampsTz();
            $table->index(['empresa_id', 'pago_recibido_id'], 'idx_pago_aplicaciones_pago');
            $table->index(['empresa_id', 'deuda_id'], 'idx_pago_aplicaciones_deuda');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pago_aplicaciones');

        Schema::table('pagos_recibidos', function (Blueprint $table): void {
            $table->dropColumn(['monto_aplicado_cents', 'monto_disponible_cents']);
        });

        Schema::table('deudas', function (Blueprint $table): void {
            $table->dropColumn(['monto_pagado_cents', 'saldo_pendiente_cents']);
        });

        Schema::table('clientes', function (Blueprint $table): void {
            $table->dropUnique(['portal_token']);
            $table->dropColumn(['saldo_favor_cents', 'portal_token']);
        });
    }
};

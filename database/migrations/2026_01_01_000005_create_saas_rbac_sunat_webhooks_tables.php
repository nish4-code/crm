<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('empresas', function (Blueprint $table): void {
            $table->string('ruc', 15)->nullable()->after('slug');
            $table->string('plan_saas', 30)->default('empresarial')->after('ruc');
            $table->unsignedInteger('limite_dispositivos')->default(20)->after('plan_saas');
            $table->unsignedInteger('limite_clientes')->default(50000)->after('limite_dispositivos');
        });

        Schema::create('sucursales', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->string('nombre', 120);
            $table->string('codigo', 30);
            $table->string('direccion', 220)->nullable();
            $table->boolean('activo')->default(true);
            $table->timestampsTz();
            $table->unique(['empresa_id', 'codigo'], 'uq_sucursales_empresa_codigo');
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->foreignUuid('sucursal_id')->nullable()->after('empresa_id')->constrained('sucursales')->nullOnDelete();
        });

        Schema::create('comprobantes_electronicos', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('cliente_id')->constrained('clientes')->restrictOnDelete();
            $table->foreignUuid('deuda_id')->nullable()->constrained('deudas')->nullOnDelete();
            $table->foreignUuid('pago_recibido_id')->nullable()->constrained('pagos_recibidos')->nullOnDelete();
            $table->string('tipo_comprobante', 20);
            $table->string('serie', 10);
            $table->unsignedInteger('correlativo');
            $table->string('numero_completo', 30);
            $table->string('moneda', 5)->default('PEN');
            $table->bigInteger('subtotal_cents');
            $table->bigInteger('igv_cents');
            $table->bigInteger('total_cents');
            $table->string('estado_sunat', 20)->default('emitido');
            $table->string('hash_cpe', 64)->nullable();
            $table->jsonb('respuesta_ose')->nullable();
            $table->timestampTz('emitido_at')->nullable();
            $table->timestampsTz();
            $table->unique(['empresa_id', 'serie', 'correlativo'], 'uq_cpe_empresa_serie_corr');
            $table->index(['empresa_id', 'estado_sunat', 'emitido_at'], 'idx_cpe_empresa_estado');
        });

        Schema::create('webhook_endpoints', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->string('nombre', 120);
            $table->string('url', 255);
            $table->string('secret_hmac', 80);
            $table->jsonb('eventos');
            $table->boolean('activo')->default(true);
            $table->timestampTz('ultimo_envio_at')->nullable();
            $table->unsignedSmallInteger('ultimo_estado_http')->nullable();
            $table->timestampsTz();
            $table->index(['empresa_id', 'activo'], 'idx_webhooks_empresa');
        });

        Schema::create('webhook_entregas', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('webhook_endpoint_id')->constrained('webhook_endpoints')->cascadeOnDelete();
            $table->string('evento', 60);
            $table->jsonb('payload');
            $table->unsignedSmallInteger('estado_http')->nullable();
            $table->boolean('exitoso')->default(false);
            $table->text('respuesta')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->index(['empresa_id', 'created_at'], 'idx_webhook_entregas_empresa');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('webhook_entregas');
        Schema::dropIfExists('webhook_endpoints');
        Schema::dropIfExists('comprobantes_electronicos');

        Schema::table('users', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('sucursal_id');
        });

        Schema::dropIfExists('sucursales');

        Schema::table('empresas', function (Blueprint $table): void {
            $table->dropColumn(['ruc', 'plan_saas', 'limite_dispositivos', 'limite_clientes']);
        });
    }
};

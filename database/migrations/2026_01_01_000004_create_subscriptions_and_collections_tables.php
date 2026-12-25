<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('planes', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->string('nombre', 140);
            $table->text('descripcion')->nullable();
            $table->bigInteger('monto_cents');
            $table->string('periodicidad', 20)->default('mensual');
            $table->unsignedSmallInteger('dia_vencimiento_default')->default(10);
            $table->bigInteger('mora_diaria_cents')->default(0);
            $table->boolean('activo')->default(true);
            $table->timestampsTz();
            $table->index(['empresa_id', 'activo'], 'idx_planes_empresa');
        });

        Schema::create('suscripciones', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('cliente_id')->constrained('clientes')->restrictOnDelete();
            $table->foreignUuid('plan_id')->constrained('planes')->restrictOnDelete();
            $table->string('estado', 20)->default('activa');
            $table->date('fecha_inicio');
            $table->date('proximo_vencimiento');
            $table->bigInteger('monto_personalizado_cents')->nullable();
            $table->unsignedSmallInteger('dia_vencimiento')->default(10);
            $table->string('ultimo_periodo_generado', 20)->nullable();
            $table->timestampsTz();
            $table->index(['empresa_id', 'estado', 'proximo_vencimiento'], 'idx_suscripciones_ciclo');
        });

        Schema::table('deudas', function (Blueprint $table): void {
            $table->foreignUuid('suscripcion_id')->nullable()->after('cliente_id')->constrained('suscripciones')->nullOnDelete();
        });

        Schema::create('plantillas_notificacion', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->string('nombre', 120);
            $table->string('canal', 20)->default('whatsapp');
            $table->string('evento', 30)->default('recordatorio_previo');
            $table->string('asunto', 160)->nullable();
            $table->text('cuerpo');
            $table->boolean('activo')->default(true);
            $table->timestampsTz();
            $table->index(['empresa_id', 'canal', 'activo'], 'idx_plantillas_empresa');
        });

        Schema::create('notificaciones_cobranza', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->constrained('empresas')->restrictOnDelete();
            $table->foreignUuid('cliente_id')->constrained('clientes')->cascadeOnDelete();
            $table->foreignUuid('deuda_id')->nullable()->constrained('deudas')->nullOnDelete();
            $table->string('canal', 20);
            $table->string('destino', 120);
            $table->text('mensaje');
            $table->string('estado', 20)->default('enviada');
            $table->text('respuesta_proveedor')->nullable();
            $table->timestampTz('enviada_at')->nullable();
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
            $table->index(['empresa_id', 'created_at'], 'idx_notif_cobranza_empresa');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notificaciones_cobranza');
        Schema::dropIfExists('plantillas_notificacion');

        Schema::table('deudas', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('suscripcion_id');
        });

        Schema::dropIfExists('suscripciones');
        Schema::dropIfExists('planes');
    }
};

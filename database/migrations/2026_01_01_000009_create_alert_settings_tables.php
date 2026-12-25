<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('configuracion_alertas', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('empresa_id')->unique()->constrained('empresas')->restrictOnDelete();
            $table->boolean('correo_habilitado')->default(false);
            $table->string('correo_remitente_nombre', 120)->nullable();
            $table->string('correo_remitente_email', 150)->nullable();
            $table->jsonb('usuarios_destinatarios')->nullable();
            $table->jsonb('correos_adicionales')->nullable();
            $table->boolean('telegram_habilitado')->default(false);
            $table->string('telegram_bot_token', 180)->nullable();
            $table->string('telegram_chat_id', 80)->nullable();
            $table->jsonb('eventos')->nullable();
            $table->timestampsTz();
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('alter table configuracion_alertas enable row level security');
            DB::statement('drop policy if exists rls_empresa_isolation on configuracion_alertas');
            DB::statement(
                "create policy rls_empresa_isolation on configuracion_alertas using (coalesce(nullif(current_setting('app.empresa_id', true), '')::uuid, empresa_id) = empresa_id)"
            );
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('drop policy if exists rls_empresa_isolation on configuracion_alertas');
            DB::statement('alter table configuracion_alertas disable row level security');
        }

        Schema::dropIfExists('configuracion_alertas');
    }
};

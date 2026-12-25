<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('densidad_tabla', 20)->default('comoda')->after('activo');
            $table->timestampTz('notificaciones_leidas_at')->nullable()->after('densidad_tabla');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn(['densidad_tabla', 'notificaciones_leidas_at']);
        });
    }
};

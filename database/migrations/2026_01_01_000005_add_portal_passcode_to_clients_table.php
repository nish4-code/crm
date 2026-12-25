<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('clients', function (Blueprint $table): void {
            $table->string('portal_passcode_hash')->nullable()->after('portal_token');
            $table->string('portal_passcode_type', 16)->nullable()->after('portal_passcode_hash');
        });
    }

    public function down(): void
    {
        Schema::table('clients', function (Blueprint $table): void {
            $table->dropColumn(['portal_passcode_hash', 'portal_passcode_type']);
        });
    }
};

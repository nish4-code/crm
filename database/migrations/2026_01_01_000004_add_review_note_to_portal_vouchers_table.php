<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('portal_vouchers', function (Blueprint $table): void {
            $table->string('review_note', 250)->nullable()->after('rejection_reason');
        });
    }

    public function down(): void
    {
        Schema::table('portal_vouchers', function (Blueprint $table): void {
            $table->dropColumn('review_note');
        });
    }
};

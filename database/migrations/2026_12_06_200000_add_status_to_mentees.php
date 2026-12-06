<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('mentees', function (Blueprint $t) {
            $t->string('status', 20)->default('active')->after('start_date');
            $t->timestamp('ended_at')->nullable()->after('status');
        });
    }

    public function down(): void
    {
        Schema::table('mentees', function (Blueprint $t) {
            $t->dropColumn(['status', 'ended_at']);
        });
    }
};

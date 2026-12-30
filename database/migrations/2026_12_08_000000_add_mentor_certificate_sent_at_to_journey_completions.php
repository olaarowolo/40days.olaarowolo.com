<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('journey_completions', function (Blueprint $t) {
            $t->timestamp('mentor_certificate_sent_at')->nullable()->after('certificate_issued_at');
        });
    }

    public function down(): void
    {
        Schema::table('journey_completions', function (Blueprint $t) {
            $t->dropColumn('mentor_certificate_sent_at');
        });
    }
};

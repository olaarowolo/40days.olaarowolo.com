<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('journey_completions', function (Blueprint $t) {
            $t->id();
            $t->string('mentee_id', 64)->unique();
            $t->integer('days_done');
            $t->integer('longest_streak');
            $t->string('certificate_code', 32)->unique();
            $t->timestamp('certificate_issued_at')->nullable();
            $t->string('beyond_success_interested', 3)->default('no');
            $t->timestamp('beyond_success_enrolled_at')->nullable();
            $t->timestamp('created_at')->useCurrent();
            $t->foreign('mentee_id')->references('mentee_id')->on('mentees')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('journey_completions');
    }
};

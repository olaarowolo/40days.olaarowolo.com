<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('mentees', function (Blueprint $t) {
            $t->string('mentee_id', 64)->primary();
            $t->string('name', 120);
            $t->string('email', 190)->unique();
            $t->string('mentor_email', 190);
            $t->string('pin_hash', 255);
            $t->string('salt', 64);
            $t->date('start_date')->nullable();
            $t->timestamp('created_at')->useCurrent();
            $t->timestamp('last_access_at')->nullable();
            $t->index('mentor_email');
        });
        Schema::create('mentors', function (Blueprint $t) {
            $t->string('mentor_id', 64)->primary();
            $t->string('name', 120);
            $t->string('email', 190)->unique();
            $t->string('pin_hash', 255);
            $t->string('salt', 64);
            $t->timestamp('created_at')->useCurrent();
        });
        Schema::create('responses', function (Blueprint $t) {
            $t->string('response_id', 64)->primary();
            $t->string('mentee_id', 64);
            $t->integer('day');
            $t->text('q1')->nullable();
            $t->text('q2')->nullable();
            $t->text('q3')->nullable();
            $t->text('other_reflections')->nullable();
            $t->text('remarks')->nullable();
            $t->timestamp('submitted_at');
            $t->timestamp('updated_at');
            $t->unique(['mentee_id', 'day']);
            $t->index('mentee_id');
            $t->foreign('mentee_id')->references('mentee_id')->on('mentees')->cascadeOnDelete();
        });
        Schema::create('black_page', function (Blueprint $t) {
            $t->string('post_id', 64)->primary();
            $t->string('mentee_id', 64);
            $t->string('author_name', 120);
            $t->integer('day');
            $t->text('third_question');
            $t->timestamp('created_at')->useCurrent();
            $t->index('created_at');
        });
        Schema::create('mentor_comments', function (Blueprint $t) {
            $t->string('comment_id', 64)->primary();
            $t->string('mentee_id', 64);
            $t->string('mentor_email', 190);
            $t->integer('day');
            $t->text('text');
            $t->timestamp('created_at')->useCurrent();
            $t->index(['mentee_id', 'day']);
        });
        Schema::create('invites', function (Blueprint $t) {
            $t->string('invite_id', 64)->primary();
            $t->string('token', 64)->unique();
            $t->string('name', 120);
            $t->string('email', 190);
            $t->string('mentor_email', 190);
            $t->string('type', 20);
            $t->date('start_date')->nullable();
            $t->timestamp('created_at')->useCurrent();
            $t->timestamp('expires_at');
            $t->string('used', 3)->default('no');
            $t->index('token');
        });
        Schema::create('backdate_approvals', function (Blueprint $t) {
            $t->string('approval_id', 64)->primary();
            $t->string('mentee_id', 64);
            $t->string('mentor_email', 190);
            $t->integer('day');
            $t->timestamp('created_at')->useCurrent();
            $t->string('used', 3)->default('no');
            $t->index(['mentee_id', 'day', 'used']);
        });
        Schema::create('submission_approvals', function (Blueprint $t) {
            $t->string('approval_id', 64)->primary();
            $t->string('mentee_id', 64);
            $t->string('mentor_email', 190);
            $t->integer('day');
            $t->timestamp('created_at')->useCurrent();
            $t->string('approved', 3)->default('no');
            $t->index(['mentee_id', 'day', 'approved']);
        });
        Schema::create('messages', function (Blueprint $t) {
            $t->string('message_id', 64)->primary();
            $t->string('from_email', 190);
            $t->string('to_email', 190);
            $t->string('mentee_id', 64)->nullable();
            $t->text('body');
            $t->timestamp('created_at')->useCurrent();
            $t->string('read_flag', 3)->default('no');
            $t->index(['to_email', 'read_flag']);
        });
        Schema::create('responses_archive', function (Blueprint $t) {
            $t->string('archive_id', 64)->primary();
            $t->string('mentee_id', 64);
            $t->integer('day');
            $t->text('q1')->nullable();
            $t->text('q2')->nullable();
            $t->text('q3')->nullable();
            $t->text('other_reflections')->nullable();
            $t->text('remarks')->nullable();
            $t->timestamp('submitted_at')->nullable();
            $t->integer('attempt_no')->default(1);
            $t->timestamp('archived_at')->useCurrent();
            $t->index('mentee_id');
        });
        Schema::create('streak_stats', function (Blueprint $t) {
            $t->string('mentee_id', 64)->primary();
            $t->integer('days_done')->default(0);
            $t->integer('current_streak')->default(0);
            $t->integer('best_streak')->default(0);
            $t->boolean('broken')->default(false);
            $t->integer('words_total')->default(0);
            $t->timestamp('computed_at')->nullable();
        });
        Schema::create('outbound_emails', function (Blueprint $t) {
            $t->id();
            $t->string('kind', 40);
            $t->string('to_email', 190);
            $t->json('payload')->nullable();
            $t->timestamp('created_at')->useCurrent();
            $t->timestamp('sent_at')->nullable();
            $t->string('last_error', 500)->nullable();
            $t->index(['sent_at', 'created_at']);
        });
    }
    public function down(): void {
        foreach (['outbound_emails', 'streak_stats', 'responses_archive','messages','submission_approvals','backdate_approvals','invites','mentor_comments','black_page','responses','mentors','mentees'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
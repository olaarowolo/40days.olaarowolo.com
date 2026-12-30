<?php

namespace Tests\Feature;

use App\Mail\CompletedMail;
use App\Mail\MentorActivityMail;
use App\Mail\MessageMail;
use App\Mail\PinResetMail;
use App\Models\JourneyCompletion;
use App\Models\Mentee;
use App\Models\Mentor;
use App\Models\Response;
use App\Models\ResponsesArchive;
use App\Support\PinReset;
use App\Support\Pins;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class RpcTest extends TestCase
{
    use RefreshDatabase;

    private Mentor $mentor;

    private Mentee $mentee;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.auth_pepper' => 'test-pepper']);
        Mail::fake();

        $cred = Pins::hash('1234');
        $this->mentor = Mentor::create([
            'mentor_id' => 'mentor-1',
            'name' => 'Mara Wells',
            'email' => 'mara@example.com',
            'pin_hash' => $cred['hash'],
            'salt' => $cred['salt'],
            'created_at' => now(),
        ]);

        $cred = Pins::hash('1111');
        $this->mentee = Mentee::create([
            'mentee_id' => 'mentee-1',
            'name' => 'Grace',
            'email' => 'grace@example.com',
            'pin_hash' => $cred['hash'],
            'salt' => $cred['salt'],
            'mentor_email' => $this->mentor->email,
            'start_date' => now()->toDateString(),
            'created_at' => now(),
        ]);
    }

    private function rpc(string $fn, array $args = []): array
    {
        $response = $this->postJson("/api/server/{$fn}", $args);

        $response->assertStatus(200);

        return $response->json();
    }

    public function test_login_with_pin_issues_token_and_wrong_pin_fails(): void
    {
        $res = $this->rpc('loginWithPin', [['email' => 'GRACE@example.com', 'pin' => '1111']]);
        $this->assertTrue($res['ok']);
        $this->assertSame('mentee', $res['role']);
        $this->assertNotNull($res['token']);

        $res = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '9999']]);
        $this->assertFalse($res['ok']);
        $this->assertSame('Invalid credentials.', $res['error']);
    }

    public function test_five_failures_lock_the_account(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $res = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '0000']]);
            $this->assertFalse($res['ok']);
        }
        $res = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']]);
        $this->assertFalse($res['ok']);
        $this->assertStringContainsString('Too many failed attempts', $res['error']);
    }

    public function test_mentee_progress_starts_empty_and_not_broken(): void
    {
        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $res = $this->rpc('getMenteeProgress', [$token]);

        $this->assertTrue($res['ok']);
        $this->assertSame(0, $res['completedCount']);
        $this->assertSame(0, $res['currentDay']);
        $this->assertFalse($res['streakBroken']);
        $this->assertSame('Grace', $res['firstName']);
        $this->assertSame('Mara Wells', $res['mentorName']);
    }

    public function test_save_day_once_then_locked(): void
    {
        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];

        $res = $this->rpc('saveMenteeDay', [$token, ['day' => 0, 'whatIsGodSaying' => 'a', 'howToApply' => 'b', 'stepTomorrow' => 'c']]);
        $this->assertTrue($res['ok']);
        $this->assertNotNull($res['submittedAt']);

        $this->assertDatabaseHas('responses', ['mentee_id' => 'mentee-1', 'day' => 0, 'q1' => 'a']);
        Mail::assertSent(MentorActivityMail::class, fn ($m) => $m->recipient === 'mara@example.com' && $m->day === 0);

        $res = $this->rpc('saveMenteeDay', [$token, ['day' => 0, 'whatIsGodSaying' => 'again']]);
        $this->assertFalse($res['ok']);
        $this->assertStringContainsString('already submitted', $res['error']);
    }

    public function test_cannot_save_future_day(): void
    {
        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $res = $this->rpc('saveMenteeDay', [$token, ['day' => 5]]);
        $this->assertFalse($res['ok']);
        $this->assertStringContainsString("only fill today's day", $res['error']);
    }

    public function test_get_mentee_day_returns_response_and_comments(): void
    {
        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $this->rpc('saveMenteeDay', [$token, ['day' => 0, 'whatIsGodSaying' => 'a', 'howToApply' => 'b', 'stepTomorrow' => 'c']]);
        $this->rpc('addComment', [$this->mentorToken(), ['menteeId' => 'mentee-1', 'day' => 0, 'comment' => 'Keep going']]);

        $res = $this->rpc('getMenteeDay', [$token, 0]);
        $this->assertTrue($res['ok']);
        $this->assertSame('a', $res['response']['whatIsGodSaying']);
        $this->assertCount(1, $res['comments']);
        $this->assertSame('Keep going', $res['comments'][0]['comment']);
        $this->assertDatabaseHas('messages', ['mentee_id' => 'mentee-1']);
    }

    public function test_mentor_dashboard_record_and_backdate_flow(): void
    {
        $this->mentee->update(['start_date' => now()->subDays(5)->toDateString()]);
        $menteeToken = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $mentorToken = $this->mentorToken();

        $res = $this->rpc('listMentees', [$mentorToken]);
        $this->assertTrue($res['ok']);
        $this->assertCount(1, $res['mentees']);
        $this->assertSame(5, $res['mentees'][0]['currentDay']);

        $this->rpc('approveBackdate', [$mentorToken, ['menteeId' => 'mentee-1', 'day' => 2]]);
        $this->assertDatabaseHas('backdate_approvals', ['mentee_id' => 'mentee-1', 'day' => 2, 'used' => 'no']);

        $res = $this->rpc('getMenteeProgress', [$menteeToken]);
        $this->assertSame([2], $res['approvedBackdates']);

        $this->rpc('saveMenteeDay', [$menteeToken, ['day' => 2, 'whatIsGodSaying' => 'late']]);
        $this->assertDatabaseHas('backdate_approvals', ['day' => 2, 'used' => 'yes']);

        $res = $this->rpc('getMenteeRecord', [$mentorToken, 'mentee-1']);
        $this->assertTrue($res['ok']);
        $this->assertSame([2], $res['progress']['awaitingApproval']);

        $res = $this->rpc('approveSubmission', [$mentorToken, ['menteeId' => 'mentee-1', 'day' => 2]]);
        $this->assertTrue($res['ok']);
        $this->assertDatabaseHas('submission_approvals', ['day' => 2, 'approved' => 'yes']);

        $res = $this->rpc('getMenteeRecord', [$mentorToken, 'mentee-1']);
        $this->assertSame([], $res['progress']['awaitingApproval']);
    }

    public function test_mentor_cannot_see_other_mentors_mentees(): void
    {
        $cred = Pins::hash('1234');
        $other = Mentor::create([
            'mentor_id' => 'mentor-2', 'name' => 'Dan', 'email' => 'dan@example.com',
            'pin_hash' => $cred['hash'], 'salt' => $cred['salt'], 'created_at' => now(),
        ]);
        $token = $this->rpc('loginWithPin', [['email' => 'dan@example.com', 'pin' => '1234']])['token'];

        $res = $this->rpc('getMenteeRecord', [$token, 'mentee-1']);
        $this->assertFalse($res['ok']);
        $this->assertSame('Not authorized.', $res['error']);
    }

    public function test_invite_flow(): void
    {
        $mentorToken = $this->mentorToken();
        $res = $this->rpc('createInvite', [['token' => $mentorToken, 'firstName' => 'Sam', 'email' => 'sam@example.com', 'startDate' => '2026-03-01']]);
        $this->assertTrue($res['ok']);

        $token = $res['previewLink'];
        $token = substr($token, strlen('?invite='));
        $res = $this->rpc('claimInvite', [$token]);
        $this->assertTrue($res['ok']);
        $this->assertSame('sam@example.com', $res['email']);
        $this->assertSame('mara@example.com', $res['mentorEmail']);
        $this->assertSame('2026-03-01', $res['startDate']);
    }

    public function test_magic_link_flow(): void
    {
        $res = $this->rpc('requestLogin', [['email' => 'grace@example.com']]);
        $this->assertTrue($res['ok']);
        $token = substr($res['previewLink'], strlen('?magic='));

        $res = $this->rpc('claimLogin', [$token]);
        $this->assertTrue($res['ok']);
        $this->assertSame('mentee', $res['role']);

        $res = $this->rpc('claimLogin', [$token]);
        $this->assertFalse($res['ok']);
    }

    public function test_pin_reset_becomes_new_pin_on_sign_in(): void
    {
        $this->rpc('requestPinReset', [['email' => 'grace@example.com']]);
        $this->assertNotNull(PinReset::get('grace@example.com'));
        $tempPin = null;
        Mail::assertSent(PinResetMail::class, function ($m) use (&$tempPin) {
            $tempPin = $m->tempPin;

            return true;
        });
        $this->assertNotNull($tempPin);

        $res = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => $tempPin]]);
        $this->assertTrue($res['ok']);
        $this->assertTrue($res['resetPin']);
        $this->assertNull(PinReset::get('grace@example.com'));
        $this->assertTrue(Pins::verify($tempPin, $this->mentee->fresh()->salt, $this->mentee->fresh()->pin_hash));
    }

    public function test_restart_journey_archives_and_resets(): void
    {
        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $this->rpc('saveMenteeDay', [$token, ['day' => 0, 'whatIsGodSaying' => 'a', 'howToApply' => 'b', 'stepTomorrow' => 'c']]);

        $res = $this->rpc('restartJourney', [$token]);
        $this->assertTrue($res['ok']);
        $this->assertSame(0, Response::where('mentee_id', 'mentee-1')->count());
        $this->assertSame(1, ResponsesArchive::where('mentee_id', 'mentee-1')->count());
        $this->assertSame(now()->toDateString(), $this->mentee->fresh()->start_date->toDateString());
    }

    public function test_unknown_function_is_404(): void
    {
        $this->postJson('/api/server/nope')->assertStatus(404);
    }

    public function test_black_page_round_trip(): void
    {
        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $res = $this->rpc('shareMenteeBlackPage', [$token, ['day' => 0, 'thirdQuestion' => 'step']]);
        $this->assertTrue($res['ok']);

        $res = $this->rpc('getBlackPage', [$token]);
        $this->assertCount(1, $res);
        $this->assertSame('Grace', $res[0]['firstName']);
        $this->assertSame('step', $res[0]['thirdQuestion']);
    }

    public function test_mentee_can_reply_to_mentor_comment(): void
    {
        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $this->rpc('addComment', [$this->mentorToken(), ['menteeId' => 'mentee-1', 'day' => 3, 'comment' => 'Keep going']]);

        $res = $this->rpc('addMenteeComment', [$token, ['day' => 3, 'comment' => 'Thank you!']]);
        $this->assertTrue($res['ok']);
        $this->assertSame('Thank you!', $res['comment']['comment']);
        $this->assertSame('mentee', $res['comment']['author']);

        $this->assertDatabaseHas('mentor_comments', [
            'mentee_id' => 'mentee-1', 'day' => 3, 'text' => 'Thank you!', 'author' => 'mentee',
        ]);
        $this->assertDatabaseHas('messages', [
            'to_email' => 'mara@example.com', 'from_email' => 'grace@example.com',
        ]);
        Mail::assertSent(MessageMail::class, fn ($m) => $m->recipient === 'mara@example.com');

        $day = $this->rpc('getMenteeDay', [$token, 3]);
        $this->assertCount(2, $day['comments']);
        $this->assertSame('mentor', $day['comments'][0]['author']);
        $this->assertSame('mentee', $day['comments'][1]['author']);

        $record = $this->rpc('getMenteeRecord', [$this->mentorToken(), 'mentee-1']);
        $this->assertSame('mentee', $record['comments'][1]['author']);
    }

    public function test_mentee_reply_rejects_empty_text_and_invalid_day(): void
    {
        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];

        $res = $this->rpc('addMenteeComment', [$token, ['day' => 0, 'comment' => '   ']]);
        $this->assertFalse($res['ok']);
        $this->assertSame('Comment cannot be empty.', $res['error']);

        $res = $this->rpc('addMenteeComment', [$token, ['day' => 99, 'comment' => 'hi']]);
        $this->assertFalse($res['ok']);
        $this->assertSame('Invalid day.', $res['error']);
    }

    public function test_mentor_reply_requires_mentor_session(): void
    {
        $menteeToken = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $res = $this->rpc('addComment', [$menteeToken, ['menteeId' => 'mentee-1', 'day' => 0, 'comment' => 'hi']]);
        $this->assertFalse($res['ok']);
    }

    private function mentorToken(): string
    {
        return $this->rpc('loginWithPin', [['email' => 'mara@example.com', 'pin' => '1234']])['token'];
    }

    public function test_journey_finalizes_after_40_day_window(): void
    {
        $this->mentee->update(['start_date' => now()->subDays(41)->toDateString()]);
        Response::create([
            'response_id' => 'resp-1',
            'mentee_id' => 'mentee-1',
            'day' => 5,
            'q1' => 'a',
            'q2' => 'b',
            'q3' => 'c',
            'submitted_at' => now()->subDays(35),
            'updated_at' => now()->subDays(35),
        ]);

        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $res = $this->rpc('getMenteeProgress', [$token]);
        $this->assertTrue($res['ok']);
        $this->assertSame('completed', $res['status']);
        $this->assertSame(1, ResponsesArchive::where('mentee_id', 'mentee-1')->count());
        $this->assertNotNull($this->mentee->fresh()->ended_at);

        $save = $this->rpc('saveMenteeDay', [$token, ['day' => 5, 'whatIsGodSaying' => 'x']]);
        $this->assertFalse($save['ok']);
        $this->assertStringContainsString('journey has ended', $save['error']);

        $res = $this->rpc('getMenteeProgress', [$token]);
        $this->assertSame('completed', $res['status']);
        $this->assertSame(1, ResponsesArchive::where('mentee_id', 'mentee-1')->count(), 'finalize must be idempotent');
    }

    public function test_completion_creates_certificate_and_sends_email(): void
    {
        $this->mentee->update(['start_date' => now()->subDays(41)->toDateString()]);
        Response::create([
            'response_id' => 'resp-1',
            'mentee_id' => 'mentee-1',
            'day' => 5,
            'q1' => 'a',
            'q2' => 'b',
            'q3' => 'c',
            'submitted_at' => now()->subDays(35),
            'updated_at' => now()->subDays(35),
        ]);

        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $res = $this->rpc('getMenteeProgress', [$token]);

        $completion = JourneyCompletion::where('mentee_id', 'mentee-1')->first();
        $this->assertNotNull($completion);
        $this->assertSame(1, $completion->days_done);
        $this->assertMatchesRegularExpression('/^40D-[A-Z0-9]{8}$/', $completion->certificate_code);
        $this->assertNotNull($completion->certificate_issued_at);

        Mail::assertQueued(CompletedMail::class, fn ($mail) => $mail->recipient === 'grace@example.com'
            && $mail->certificateCode === $completion->certificate_code);

        $this->assertSame($completion->certificate_code, $res['certificateCode']);
        $this->assertStringContainsString('/certificate/40D-', $res['certificateUrl']);
        $this->assertFalse($res['beyondSuccessEnrolled']);

        // Idempotent: a second finalize does not duplicate the record or email.
        $this->rpc('getMenteeProgress', [$token]);
        $this->assertSame(1, JourneyCompletion::where('mentee_id', 'mentee-1')->count());
        Mail::assertQueued(CompletedMail::class, 1);
    }

    public function test_enroll_beyond_success_records_interest(): void
    {
        $this->mentee->update(['start_date' => now()->subDays(41)->toDateString()]);
        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $this->rpc('getMenteeProgress', [$token]);

        $res = $this->rpc('enrollBeyondSuccess', [$token]);
        $this->assertTrue($res['ok']);
        $this->assertTrue($res['enrolled']);

        $completion = JourneyCompletion::where('mentee_id', 'mentee-1')->first();
        $this->assertSame('yes', $completion->beyond_success_interested);
        $this->assertNotNull($completion->beyond_success_enrolled_at);

        $res = $this->rpc('getMenteeProgress', [$token]);
        $this->assertTrue($res['beyondSuccessEnrolled']);
    }

    public function test_enroll_beyond_success_requires_completion(): void
    {
        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $res = $this->rpc('enrollBeyondSuccess', [$token]);
        $this->assertFalse($res['ok']);
        $this->assertStringContainsString('No completed journey', $res['error']);
    }

    public function test_certificate_page_renders_and_404s_unknown_code(): void
    {
        $this->mentee->update(['start_date' => now()->subDays(41)->toDateString()]);
        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $res = $this->rpc('getMenteeProgress', [$token]);
        $code = $res['certificateCode'];

        $this->get('/certificate/'.$code)
            ->assertOk()
            ->assertSee('Grace')
            ->assertSee($code);

        $this->get('/certificate/40D-UNKNOWN')->assertNotFound();
    }

    public function test_counters_cap_at_40_days(): void
    {
        // Day slots run 0..40 inclusive (41 slots); counters must never exceed 40.
        $this->mentee->update(['start_date' => now()->subDays(40)->toDateString()]);
        for ($d = 0; $d <= 40; $d++) {
            Response::create([
                'response_id' => 'resp-'.$d,
                'mentee_id' => 'mentee-1',
                'day' => $d,
                'q1' => 'a', 'q2' => 'b', 'q3' => 'c',
                'submitted_at' => now()->subDays(40 - $d),
                'updated_at' => now()->subDays(40 - $d),
            ]);
        }

        $token = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']])['token'];
        $res = $this->rpc('getMenteeProgress', [$token]);
        $this->assertSame(40, $res['completedCount']);
        $this->assertSame(40, $res['longestStreak']);
        $this->assertSame(40, $res['bestCalendarStreak']);

        $mentorToken = $this->mentorToken();
        $row = $this->rpc('listMentees', [$mentorToken])['mentees'][0];
        $this->assertSame(40, $row['daysDone']);
        $this->assertSame(40, $row['longestStreak']);
        $this->assertSame(40, $row['currentStreak']);
    }

    public function test_backfill_completions_for_already_completed_mentees(): void
    {
        $this->mentee->update([
            'status' => 'completed',
            'ended_at' => now(),
            'start_date' => now()->subDays(41)->toDateString(),
        ]);
        Response::create([
            'response_id' => 'resp-1',
            'mentee_id' => 'mentee-1',
            'day' => 5,
            'q1' => 'a', 'q2' => 'b', 'q3' => 'c',
            'submitted_at' => now()->subDays(35),
            'updated_at' => now()->subDays(35),
        ]);

        $cred = Pins::hash('2222');
        $delisted = Mentee::create([
            'mentee_id' => 'mentee-2',
            'name' => 'Delilah',
            'email' => 'delilah@example.com',
            'pin_hash' => $cred['hash'],
            'salt' => $cred['salt'],
            'mentor_email' => $this->mentor->email,
            'start_date' => now()->subDays(41)->toDateString(),
            'status' => 'delisted',
            'created_at' => now(),
        ]);

        $this->artisan('app:backfill-completions')->assertSuccessful();
        $this->assertSame(1, JourneyCompletion::where('mentee_id', 'mentee-1')->count());
        $this->assertNull(JourneyCompletion::where('mentee_id', $delisted->mentee_id)->first());
        Mail::assertQueued(CompletedMail::class, 1);

        // Re-running is a no-op: no new records or emails.
        $this->artisan('app:backfill-completions')->assertSuccessful();
        $this->assertSame(1, JourneyCompletion::where('mentee_id', 'mentee-1')->count());
        Mail::assertQueued(CompletedMail::class, 1);
    }

    public function test_backfill_no_mail_creates_records_without_email(): void
    {
        $this->mentee->update([
            'status' => 'completed',
            'ended_at' => now(),
            'start_date' => now()->subDays(41)->toDateString(),
        ]);

        $this->artisan('app:backfill-completions', ['--no-mail' => true])->assertSuccessful();
        $this->assertSame(1, JourneyCompletion::where('mentee_id', 'mentee-1')->count());
        Mail::assertNothingQueued();
    }

    public function test_delist_requires_mentor_pin_and_blocks_login(): void
    {
        $token = $this->mentorToken();

        $res = $this->rpc('delistMentee', [$token, ['menteeId' => 'mentee-1', 'pin' => '0000']]);
        $this->assertFalse($res['ok']);
        $this->assertStringContainsString('Incorrect mentor PIN', $res['error']);
        $this->assertSame('active', $this->mentee->fresh()->status);

        $res = $this->rpc('delistMentee', [$token, ['menteeId' => 'mentee-1', 'pin' => '1234']]);
        $this->assertTrue($res['ok']);
        $this->assertSame('delisted', $this->mentee->fresh()->status);
        $this->assertSame(0, ResponsesArchive::where('mentee_id', 'mentee-1')->count());
        $this->assertSame('delisted', $this->rpc('listMentees', [$token])['mentees'][0]['status']);

        $res = $this->rpc('loginWithPin', [['email' => 'grace@example.com', 'pin' => '1111']]);
        $this->assertFalse($res['ok']);
        $this->assertStringContainsString('delisted', $res['error']);
    }
}

<?php

namespace App\Services\Rpc;

use App\Mail\CompletedMail;
use App\Mail\InviteMail;
use App\Mail\MentorCertificateMail;
use App\Mail\ReminderMail;
use App\Mail\StreakBrokenMail;
use App\Models\BackdateApproval;
use App\Models\Invite;
use App\Models\JourneyCompletion;
use App\Models\Mentee;
use App\Models\Mentor;
use App\Models\MentorComment;
use App\Models\Message;
use App\Models\Response;
use App\Models\ResponsesArchive;
use App\Models\SubmissionApproval;
use App\Support\Completion;
use App\Support\Journey;
use App\Support\Pins;
use App\Support\Reminders;
use App\Support\Streaks;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class MentorRpc extends Rpc
{
    /** createInvite(p) — invite a mentee by email. */
    public function createInvite(array $args): array
    {
        $p = $args[0] ?? [];
        $token = is_string($args[0] ?? null) ? $args[0] : ($p['token'] ?? null);
        $session = $this->requireSession($token, 'mentor');
        $email = strtolower(trim((string) ($p['email'] ?? '')));
        $name = trim((string) ($p['firstName'] ?? ''));
        if (strlen($name) < 2) {
            throw new \InvalidArgumentException('Please enter your name.');
        }
        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new \InvalidArgumentException('Please enter a valid email.');
        }
        $token = (string) Str::uuid();
        Invite::create([
            'invite_id' => (string) Str::uuid(),
            'token' => $token,
            'name' => $name,
            'email' => $email,
            'mentor_email' => $session['email'],
            'type' => 'mentee',
            'start_date' => $p['startDate'] ?? null,
            'created_at' => now(),
            'expires_at' => now()->addDays(7),
            'used' => 'no',
        ]);
        Mail::to($email)->send(new InviteMail($email, $name, $session['email'], $this->appUrl().'?invite='.$token));

        return ['ok' => true, 'email' => $email, 'previewLink' => '?invite='.$token];
    }

    /** claimInvite(token) — read an invite before sign-up. */
    public function claimInvite(array $args): array
    {
        $invite = Invite::where('token', (string) ($args[0] ?? ''))
            ->where('type', 'mentee')
            ->first();
        if (! $invite || strtolower((string) $invite->used) === 'yes' || $invite->expires_at->lessThanOrEqualTo(now())) {
            throw new \RuntimeException('This invite link is invalid or has expired.');
        }

        return [
            'ok' => true,
            'firstName' => $invite->name,
            'email' => $invite->email,
            'mentorEmail' => $invite->mentor_email,
            'startDate' => $invite->start_date?->toDateString(),
        ];
    }

    /** listMentees(token) — mentor dashboard rows. */
    public function listMentees(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $mentees = Mentee::where('mentor_email', $session['email'])->get();
        $mentees->each(fn ($m) => Journey::finalizeIfEnded($m));
        $responses = Response::whereIn('mentee_id', $mentees->pluck('mentee_id'))->get()->groupBy('mentee_id');
        $archived = ResponsesArchive::whereIn('mentee_id', $mentees->pluck('mentee_id'))->get()->groupBy('mentee_id');

        return [
            'ok' => true,
            'mentees' => $mentees->map(function ($m) use ($responses, $archived) {
                $byDay = $this->byDay($responses->get($m->mentee_id, collect()));
                $stats = Streaks::compute($m->toArray(), $byDay);
                $bestEver = $stats['best'];
                foreach ($archived->get($m->mentee_id, collect())->groupBy('attempt_no') as $attemptRows) {
                    $bestEver = max($bestEver, Streaks::bestRun($attemptRows->pluck('day')));
                }

                return [
                    'menteeId' => $m->mentee_id,
                    'firstName' => $m->name,
                    'email' => $m->email,
                    'mentorEmail' => $m->mentor_email,
                    'createdAt' => $m->created_at?->toISOString(),
                    'lastAccessAt' => $this->lastActivity($byDay),
                    'daysDone' => $stats['daysDone'],
                    'currentStreak' => $stats['current'],
                    'longestStreak' => $stats['best'],
                    'allTimeBestStreak' => $bestEver,
                    'currentDay' => Streaks::currentDayFromStart($m->toArray()),
                    'submittedToday' => isset($byDay[Streaks::currentDayFromStart($m->toArray())]),
                    'status' => $m->status,
                    'endedAt' => $m->ended_at?->toISOString(),
                ];
            })->all(),
        ];
    }

    /** exportMenteesCsv(token) — CSV of every record for the mentor's own mentees. */
    public function exportMenteesCsv(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $mentees = Mentee::where('mentor_email', $session['email'])->get();
        $mentees->each(fn ($m) => Journey::finalizeIfEnded($m));

        $responses = Response::whereIn('mentee_id', $mentees->pluck('mentee_id'))->get()
            ->groupBy('mentee_id');
        $comments = MentorComment::whereIn('mentee_id', $mentees->pluck('mentee_id'))->get()
            ->groupBy(fn ($c) => $c->mentee_id.':'.$c->day);

        return [
            'ok' => true,
            'filename' => 'mentee-records-'.now()->toDateString().'.csv',
            'csv' => $this->recordsCsv($mentees->sortBy('name'), $responses, $comments),
        ];
    }

    /** exportMenteeRecordCsv(token, menteeId) — CSV of one mentee's record. */
    public function exportMenteeRecordCsv(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $mentee = Mentee::where('mentee_id', (string) ($args[1] ?? ''))->first();
        $this->assertOwns($session, $mentee);
        Journey::finalizeIfEnded($mentee);

        $responses = Response::where('mentee_id', $mentee->mentee_id)->get()->groupBy('mentee_id');
        $comments = MentorComment::where('mentee_id', $mentee->mentee_id)->get()
            ->groupBy(fn ($c) => $c->mentee_id.':'.$c->day);

        return [
            'ok' => true,
            'filename' => 'record-'.Str::slug($mentee->name).'-'.now()->toDateString().'.csv',
            'csv' => $this->recordsCsv(collect([$mentee]), $responses, $comments),
        ];
    }

    /** exportMenteeArchiveCsv(token, menteeId) — CSV of one mentee's archived attempts only. */
    public function exportMenteeArchiveCsv(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $mentee = Mentee::where('mentee_id', (string) ($args[1] ?? ''))->first();
        $this->assertOwns($session, $mentee);

        return [
            'ok' => true,
            'filename' => 'archive-'.Str::slug($mentee->name).'-'.now()->toDateString().'.csv',
            'csv' => $this->recordsCsv(collect([$mentee]), collect(), collect(), true),
        ];
    }

    /** updateMentorName(token, name) — update the signed-in mentor's display name. */
    public function updateMentorName(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $name = trim((string) ($args[1] ?? ''));
        if (mb_strlen($name) < 2 || mb_strlen($name) > 120) {
            throw new \InvalidArgumentException('Name must be between 2 and 120 characters.');
        }
        $mentor = $this->mentorByEmail($session['email']);
        if (! $mentor) {
            throw new \RuntimeException('Mentor not found.');
        }
        $mentor->update(['name' => $name]);

        return ['ok' => true, 'name' => $mentor->name];
    }

    /** resendCompletionEmails(token, menteeId) — resend certificate emails for a completed mentee. */
    public function resendCompletionEmails(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $mentee = Mentee::where('mentee_id', (string) ($args[1] ?? ''))->first();
        $this->assertOwns($session, $mentee);
        $completion = JourneyCompletion::where('mentee_id', $mentee->mentee_id)->first();
        if (! $completion) {
            throw new \RuntimeException($mentee->name.' has no completed journey to resend.');
        }
        Mail::to($mentee->mentor_email)->queue(new MentorCertificateMail(
            $mentee->mentor_email,
            $mentee->name,
            $completion->days_done,
            $completion->longest_streak,
            Completion::certificateUrl($completion->certificate_code),
            $completion->certificate_code,
        ));
        Mail::to($mentee->email)->queue(new CompletedMail(
            $mentee->email,
            $mentee->name,
            $completion->days_done,
            $completion->longest_streak,
            Completion::certificateUrl($completion->certificate_code),
            $completion->certificate_code,
            Reminders::magicLink($mentee),
        ));
        $completion->update(['mentor_certificate_sent_at' => now()]);

        return ['ok' => true];
    }

    /** sendManualReminder(token, menteeId) — nudge a mentee who has not submitted today. */
    public function sendManualReminder(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $mentee = Mentee::where('mentee_id', (string) ($args[1] ?? ''))->first();
        $this->assertOwns($session, $mentee);
        if ($mentee->status !== Journey::ACTIVE) {
            throw new \RuntimeException($mentee->name."'s journey has ended ({$mentee->status}).");
        }

        $byDay = Reminders::byDay($mentee);
        $currentDay = Streaks::currentDayFromStart($mentee->toArray());
        if (isset($byDay[$currentDay])) {
            throw new \RuntimeException($mentee->name.' has already submitted for today.');
        }

        $stats = Streaks::compute($mentee->toArray(), $byDay);
        if ($stats['broken']) {
            // Broken streak: send the recovery nudge instead of the daily reminder.
            Mail::to($mentee->email)->send(new StreakBrokenMail(
                $mentee->email,
                $mentee->name,
                $stats['daysDone'],
                Reminders::magicLink($mentee),
                3
            ));

            return ['ok' => true, 'email' => $mentee->email, 'day' => $currentDay, 'kind' => 'broken-streak'];
        }

        Mail::to($mentee->email)->send(new ReminderMail(
            $mentee->email,
            $mentee->name,
            $stats['current'],
            $stats['daysDone'],
            Reminders::magicLink($mentee)
        ));

        return ['ok' => true, 'email' => $mentee->email, 'day' => $currentDay, 'kind' => 'daily'];
    }

    /** delistMentee(token, payload) — remove a mentee; requires the mentor's PIN. */
    public function delistMentee(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $payload = $args[1] ?? [];
        $mentee = Mentee::where('mentee_id', (string) ($payload['menteeId'] ?? ''))->first();
        $this->assertOwns($session, $mentee);
        if ($mentee->status !== Journey::ACTIVE) {
            throw new \RuntimeException($mentee->name.' is already '.$mentee->status.'.');
        }
        $mentor = $this->mentorByEmail($session['email']);
        if (! $mentor || ! Pins::verify((string) ($payload['pin'] ?? ''), $mentor->salt, $mentor->pin_hash)) {
            throw new \RuntimeException('Incorrect mentor PIN. The mentee was not delisted.');
        }
        Journey::end($mentee, Journey::DELISTED);
        Message::create([
            'message_id' => (string) Str::uuid(),
            'from_email' => $session['email'],
            'to_email' => $mentee->email,
            'mentee_id' => $mentee->mentee_id,
            'body' => 'Your mentor removed you from the 40 Days programme. Your reflections have been archived.',
            'created_at' => now(),
            'read_flag' => 'no',
        ]);

        return ['ok' => true, 'menteeId' => $mentee->mentee_id, 'status' => $mentee->status];
    }

    /** getMenteeRecord(token, menteeId) */
    public function getMenteeRecord(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $mentee = Mentee::where('mentee_id', (string) ($args[1] ?? ''))->first();
        $this->assertOwns($session, $mentee);
        Journey::finalizeIfEnded($mentee);
        $responses = Response::where('mentee_id', $mentee->mentee_id)->get();
        $comments = MentorComment::where('mentee_id', $mentee->mentee_id)->orderBy('created_at')->get();
        $byDay = $this->byDay($responses);
        $completed = [];
        foreach (array_keys($byDay) as $d) {
            $completed[(string) $d] = true;
        }
        $stats = Streaks::compute($mentee->toArray(), $byDay);
        $currentDay = Streaks::currentDayFromStart($mentee->toArray());
        $history = $this->attemptHistory($mentee, $responses);

        return [
            'ok' => true,
            'pastAttempts' => $history['attempts'],
            'allTimeBestStreak' => $history['bestEver'],
            'mentee' => [
                'menteeId' => $mentee->mentee_id,
                'firstName' => $mentee->name,
                'email' => $mentee->email,
                'mentorEmail' => $mentee->mentor_email,
                'createdAt' => $mentee->created_at?->toISOString(),
                'lastAccessAt' => $this->lastActivity($responses),
                'startDate' => $mentee->start_date?->toDateString(),
                'status' => $mentee->status,
                'endedAt' => $mentee->ended_at?->toISOString(),
            ],
            'responses' => $responses->map(fn ($r) => $r->toFeArray())->values()->all(),
            'comments' => $comments->map(fn ($c) => [
                'day' => (int) $c->day,
                'comment' => $c->text,
                'author' => $c->isFromMentee() ? 'mentee' : 'mentor',
                'createdAt' => $c->created_at?->toISOString(),
            ])->all(),
            'progress' => [
                'completed' => $completed,
                'completedCount' => min(count($completed), Streaks::JOURNEY_DAYS),
                'currentDay' => $currentDay,
                'currentStreak' => $stats['current'],
                'longestStreak' => $stats['best'],
                'approvedBackdates' => $this->approvedBackdates($mentee->mentee_id),
                'awaitingApproval' => $this->pendingSubmissionApprovals($mentee->mentee_id, $currentDay, $completed),
            ],
        ];
    }

    /** addComment(token, payload) */
    public function addComment(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $payload = $args[1] ?? [];
        $mentee = Mentee::where('mentee_id', (string) ($payload['menteeId'] ?? ''))->first();
        $this->assertOwns($session, $mentee);
        $text = trim((string) ($payload['comment'] ?? ''));
        if ($text === '') {
            throw new \InvalidArgumentException('Comment cannot be empty.');
        }
        $comment = MentorComment::create([
            'comment_id' => (string) Str::uuid(),
            'mentee_id' => $mentee->mentee_id,
            'mentor_email' => $session['email'],
            'day' => (int) ($payload['day'] ?? 0) ?: 0,
            'text' => $text,
            'created_at' => now(),
        ]);
        $this->notifyMentee($session['email'], $mentee->email, $mentee->mentee_id, 'Your mentor left a comment on day '.($comment->day ?: '-').': '.$text, true);

        return [
            'ok' => true,
            'comment' => [
                'CommentId' => $comment->comment_id,
                'MenteeId' => $comment->mentee_id,
                'MentorEmail' => $comment->mentor_email,
                'Day' => $comment->day,
                'Text' => $comment->text,
                'CreatedAt' => $comment->created_at?->toISOString(),
            ],
        ];
    }

    /** saveMentorRemark(token, payload) */
    public function saveMentorRemark(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $payload = $args[1] ?? [];
        $mentee = Mentee::where('mentee_id', (string) ($payload['menteeId'] ?? ''))->first();
        $this->assertOwns($session, $mentee);
        $response = Response::where('mentee_id', $mentee->mentee_id)
            ->where('day', (int) ($payload['day'] ?? 0))
            ->first();
        if (! $response) {
            throw new \RuntimeException('No reflection found for this day.');
        }
        $remarksText = (string) ($payload['remarks'] ?? '');
        $hadRemarks = trim((string) $response->remarks) !== '';
        $now = now();
        // Track remark history separately from updated_at so that a mentor
        // remark is never mistaken for a mentee edit of the reflection.
        $response->update([
            'remarks' => $remarksText,
            'remarks_added_at' => $hadRemarks ? $response->remarks_added_at : $now,
            'remarks_updated_at' => $hadRemarks ? $now : null,
        ]);
        if (trim($remarksText) !== '') {
            $verb = $hadRemarks ? 'updated' : 'added';
            $this->notifyMentee($session['email'], $mentee->email, $mentee->mentee_id, 'Your mentor '.$verb.' remarks on day '.$response->day.': '.trim($remarksText));
        }

        return ['ok' => true];
    }

    /** reassignMentee(token, payload) */
    public function reassignMentee(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $payload = $args[1] ?? [];
        $mentee = Mentee::where('mentee_id', (string) ($payload['menteeId'] ?? ''))->first();
        $this->assertOwns($session, $mentee);
        $newMentorEmail = strtolower(trim((string) ($payload['mentorEmail'] ?? '')));
        if (! $this->mentorByEmail($newMentorEmail)) {
            throw new \RuntimeException('New mentor not found.');
        }
        $mentee->update(['mentor_email' => $newMentorEmail]);

        return ['ok' => true, 'mentorEmail' => $newMentorEmail];
    }

    /** approveBackdate(token, payload) — permission to fill a past day. */
    public function approveBackdate(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $payload = $args[1] ?? [];
        $mentee = Mentee::where('mentee_id', (string) ($payload['menteeId'] ?? ''))->first();
        $this->assertOwns($session, $mentee);
        $day = (int) ($payload['day'] ?? -1);
        if ($day < 0 || $day > Streaks::JOURNEY_DAYS) {
            throw new \InvalidArgumentException('Invalid day.');
        }
        $currentDay = Streaks::currentDayFromStart($mentee->toArray());
        if ($day >= $currentDay) {
            throw new \RuntimeException('Only past days can be approved for backdating.');
        }
        if (BackdateApproval::where('mentee_id', $mentee->mentee_id)->where('day', $day)->where('used', '!=', 'yes')->exists()) {
            throw new \RuntimeException('Day '.$day.' already has a pending approval.');
        }
        BackdateApproval::create([
            'approval_id' => (string) Str::uuid(),
            'mentee_id' => $mentee->mentee_id,
            'mentor_email' => $session['email'],
            'day' => $day,
            'created_at' => now(),
            'used' => 'no',
        ]);
        $this->notifyMentee($session['email'], $mentee->email, $mentee->mentee_id, 'Your mentor approved backdating day '.$day.'. Fill it before it is used.', true);

        return ['ok' => true];
    }

    /** approveSubmission(token, payload) — post-submission approval of a backdated day. */
    public function approveSubmission(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $payload = $args[1] ?? [];
        $mentee = Mentee::where('mentee_id', (string) ($payload['menteeId'] ?? ''))->first();
        $this->assertOwns($session, $mentee);
        $day = (int) ($payload['day'] ?? -1);
        $currentDay = Streaks::currentDayFromStart($mentee->toArray());
        if (! ($day >= 0 && $day < $currentDay)) {
            throw new \RuntimeException('Only submitted past days can be approved.');
        }
        if (! Response::where('mentee_id', $mentee->mentee_id)->where('day', $day)->exists()) {
            throw new \RuntimeException('No submission found for day '.$day.'.');
        }
        $existing = SubmissionApproval::where('mentee_id', $mentee->mentee_id)->where('day', $day)->first();
        if ($existing) {
            $existing->update(['approved' => 'yes']);
        } else {
            SubmissionApproval::create([
                'approval_id' => (string) Str::uuid(),
                'mentee_id' => $mentee->mentee_id,
                'mentor_email' => $session['email'],
                'day' => $day,
                'created_at' => now(),
                'approved' => 'yes',
            ]);
        }
        $this->notifyMentee($session['email'], $mentee->email, $mentee->mentee_id, 'Your mentor approved your day '.$day.' submission.', true);

        return ['ok' => true, 'day' => $day];
    }

    /** setStartDate(token, payload) */
    public function setStartDate(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $payload = $args[1] ?? [];
        $mentee = Mentee::where('mentee_id', (string) ($payload['menteeId'] ?? ''))->first();
        $this->assertOwns($session, $mentee);
        $parsed = Streaks::parseStartDate($payload['startDate'] ?? null);
        if (! $parsed) {
            throw new \InvalidArgumentException('Invalid start date.');
        }
        $mentee->update(['start_date' => $parsed->toDateString()]);
        $this->notifyMentee($session['email'], $mentee->email, $mentee->mentee_id, 'Your mentor set your journey start date to '.$parsed->format('D M j Y').'.', true);

        return ['ok' => true, 'startDate' => $parsed->toISOString()];
    }

    /** getMentorActivity(token) — bulk step-for-tomorrow feed. */
    public function getMentorActivity(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentor');
        $mentees = Mentee::where('mentor_email', $session['email'])->get();
        $names = $mentees->pluck('name', 'mentee_id');
        $responses = Response::whereIn('mentee_id', $names->keys())->orderBy('updated_at')->get();

        return [
            'ok' => true,
            'activity' => $responses->map(fn ($r) => [
                'menteeId' => $r->mentee_id,
                'firstName' => $names[$r->mentee_id] ?? '',
                'day' => $r->day,
                'stepTomorrow' => $r->q3 ?? '',
                'submittedAt' => $r->submitted_at?->toISOString(),
                'updatedAt' => $r->updated_at?->toISOString(),
            ])->values()->all(),
        ];
    }

    private function assertOwns(array $session, ?Mentee $mentee): void
    {
        if (! $mentee || strtolower((string) $mentee->mentor_email) !== strtolower((string) $session['email'])) {
            throw new \RuntimeException('Not authorized.');
        }
    }
}

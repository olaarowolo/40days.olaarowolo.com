<?php

namespace App\Services\Rpc;

use App\Mail\MentorActivityMail;
use App\Mail\MessageMail;
use App\Models\BackdateApproval;
use App\Models\BlackPagePost;
use App\Models\JourneyCompletion;
use App\Models\Mentor;
use App\Models\MentorComment;
use App\Models\Message;
use App\Models\Response;
use App\Models\ResponsesArchive;
use App\Support\Completion;
use App\Support\Journey;
use App\Support\Streaks;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class MenteeRpc extends Rpc
{
    /** getMenteeProgress(token) */
    public function getMenteeProgress(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentee');
        $mentee = $this->menteeByEmail($session['email']);
        if (! $mentee) {
            throw new \RuntimeException('Mentee not found.');
        }
        Journey::finalizeIfEnded($mentee);
        $completion = JourneyCompletion::where('mentee_id', $mentee->mentee_id)->first();
        $responses = Response::where('mentee_id', $mentee->mentee_id)->get();
        $byDay = $this->byDay($responses);
        $completed = [];
        foreach (array_keys($byDay) as $d) {
            $completed[(string) $d] = true;
        }
        $count = count($completed);
        $current = Streaks::currentDayFromStart($mentee->toArray());
        $stats = Streaks::compute($mentee->toArray(), $byDay);
        $cal = Streaks::calendarStats($responses->map->toArray());
        $mentor = $this->mentorByEmail($mentee->mentor_email);

        return [
            'ok' => true,
            'total' => Streaks::JOURNEY_DAYS,
            'status' => $mentee->status,
            'endedAt' => $mentee->ended_at?->toISOString(),
            'completed' => $completed,
            'completedCount' => min($count, Streaks::JOURNEY_DAYS),
            'currentDay' => $current,
            'currentStreak' => $stats['current'],
            'longestStreak' => $stats['best'],
            'calendarStreak' => $cal['current'],
            'bestCalendarStreak' => $cal['longest'],
            'lastSubmitDate' => $cal['lastKey'],
            'submittedToday' => $cal['lastKey'] === $cal['todayKey'],
            'streakBroken' => $stats['broken'],
            'firstName' => $mentee->name,
            'email' => $mentee->email,
            'mentorEmail' => $mentee->mentor_email,
            'mentorName' => $mentor?->name ?? '',
            'approvedBackdates' => $this->approvedBackdates($mentee->mentee_id),
            'awaitingApproval' => $this->pendingSubmissionApprovals($mentee->mentee_id, $current, $completed),
            'certificateUrl' => $completion?->certificate_code
                ? Completion::certificateUrl($completion->certificate_code) : null,
            'certificateCode' => $completion?->certificate_code,
            'beyondSuccessEnrolled' => $completion
                ? strtolower((string) $completion->beyond_success_interested) === 'yes' : false,
        ];
    }

    /** getMenteeDay(token, day) */
    public function getMenteeDay(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentee');
        $mentee = $this->menteeByEmail($session['email']);
        if (! $mentee) {
            throw new \RuntimeException('Mentee not found.');
        }
        $day = (int) ($args[1] ?? 0);
        $response = Response::where('mentee_id', $mentee->mentee_id)->where('day', $day)->first();
        $comments = MentorComment::where('mentee_id', $mentee->mentee_id)->where('day', $day)
            ->orderBy('created_at')
            ->get();

        return [
            'ok' => true,
            'day' => $day,
            'response' => $response ? $response->toFeArray() : null,
            'comments' => $comments->map(fn ($c) => [
                'comment' => $c->text,
                'author' => $c->isFromMentee() ? 'mentee' : 'mentor',
                'createdAt' => $c->created_at?->toISOString(),
            ])->all(),
        ];
    }

    /** addMenteeComment(token, payload) — mentee reply in a day's comment thread. */
    public function addMenteeComment(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentee');
        $mentee = $this->menteeByEmail($session['email']);
        if (! $mentee) {
            throw new \RuntimeException('Mentee not found.');
        }
        $payload = $args[1] ?? [];
        $day = (int) ($payload['day'] ?? -1);
        if ($day < 0 || $day > Streaks::JOURNEY_DAYS) {
            throw new \InvalidArgumentException('Invalid day.');
        }
        $text = trim((string) ($payload['comment'] ?? ''));
        if ($text === '') {
            throw new \InvalidArgumentException('Comment cannot be empty.');
        }
        $comment = MentorComment::create([
            'comment_id' => (string) Str::uuid(),
            'mentee_id' => $mentee->mentee_id,
            'mentor_email' => $mentee->mentor_email,
            'author' => 'mentee',
            'day' => $day,
            'text' => $text,
            'created_at' => now(),
        ]);
        Message::create([
            'message_id' => (string) Str::uuid(),
            'from_email' => $mentee->email,
            'to_email' => $mentee->mentor_email,
            'mentee_id' => $mentee->mentee_id,
            'body' => $mentee->name.' replied on day '.$day.': '.$text,
            'created_at' => now(),
            'read_flag' => 'no',
        ]);
        Mail::to($mentee->mentor_email)->send(new MessageMail($mentee->mentor_email, $mentee->name, $text));

        return [
            'ok' => true,
            'comment' => [
                'comment' => $comment->text,
                'author' => 'mentee',
                'createdAt' => $comment->created_at?->toISOString(),
            ],
        ];
    }

    /** saveMenteeDay(token, payload) */
    public function saveMenteeDay(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentee');
        $mentee = $this->menteeByEmail($session['email']);
        if (! $mentee) {
            throw new \RuntimeException('Mentee not found.');
        }
        $payload = $args[1] ?? [];
        $day = (int) ($payload['day'] ?? 0);
        if ($day < 0 || $day > Streaks::JOURNEY_DAYS) {
            throw new \InvalidArgumentException('Invalid day.');
        }
        if ($mentee->status !== Journey::ACTIVE) {
            throw new \RuntimeException('Your journey has ended. Your reflections are archived and read-only.');
        }
        $currentDay = Streaks::currentDayFromStart($mentee->toArray());
        if ($day > $currentDay) {
            throw new \RuntimeException("You can only fill today's day ({$currentDay}).");
        }
        if (Response::where('mentee_id', $mentee->mentee_id)->where('day', $day)->exists()) {
            throw new \RuntimeException("Day {$day} is already submitted and can no longer be edited.");
        }
        if ($day < $currentDay) {
            BackdateApproval::where('mentee_id', $mentee->mentee_id)
                ->where('day', $day)
                ->where('used', '!=', 'yes')
                ->update(['used' => 'yes']);
        }

        $now = now();
        $response = Response::create([
            'response_id' => (string) Str::uuid(),
            'mentee_id' => $mentee->mentee_id,
            'day' => $day,
            'q1' => (string) ($payload['whatIsGodSaying'] ?? ''),
            'q2' => (string) ($payload['howToApply'] ?? ''),
            'q3' => (string) ($payload['stepTomorrow'] ?? ''),
            'other_reflections' => (string) ($payload['otherReflections'] ?? ''),
            'remarks' => (string) ($payload['remarks'] ?? ''),
            'submitted_at' => $now,
            'updated_at' => $now,
        ]);

        $byDay = $this->byDay(Response::where('mentee_id', $mentee->mentee_id)->get());
        $stats = Streaks::compute($mentee->toArray(), $byDay);
        Mail::to($mentee->mentor_email)->send(new MentorActivityMail(
            $mentee->mentor_email,
            $mentee->name,
            $day,
            [
                'q1' => $response->q1,
                'q2' => $response->q2,
                'q3' => $response->q3,
                'otherReflections' => $response->other_reflections,
            ],
            $stats
        ));

        return [
            'ok' => true,
            'day' => $day,
            'submittedAt' => $response->submitted_at?->toISOString(),
            'updatedAt' => $response->updated_at?->toISOString(),
        ];
    }

    /** shareMenteeBlackPage(token, payload) */
    public function shareMenteeBlackPage(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentee');
        $mentee = $this->menteeByEmail($session['email']);
        if (! $mentee) {
            throw new \RuntimeException('Mentee not found.');
        }
        $payload = $args[1] ?? [];
        $text = trim((string) ($payload['thirdQuestion'] ?? ''));
        if ($text === '') {
            throw new \InvalidArgumentException('Write something first.');
        }
        BlackPagePost::create([
            'post_id' => (string) Str::uuid(),
            'mentee_id' => $mentee->mentee_id,
            'author_name' => $mentee->name,
            'day' => (int) ($payload['day'] ?? 0) ?: 0,
            'third_question' => $text,
            'created_at' => now(),
        ]);

        return ['ok' => true];
    }

    /** getBlackPage(token) */
    public function getBlackPage(array $args): array
    {
        $this->requireSession($args[0] ?? null);
        $posts = BlackPagePost::orderByDesc('created_at')->get();

        return $posts->map(fn ($p) => [
            'firstName' => $p->author_name ?: 'A traveler',
            'day' => $p->day ?: null,
            'thirdQuestion' => $p->third_question ?? '',
            'createdAt' => $p->created_at?->toISOString(),
        ])->all();
    }

    /** restartJourney(token) — archive responses, start a fresh attempt today. */
    public function restartJourney(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentee');
        $mentee = $this->menteeByEmail($session['email']);
        if (! $mentee) {
            throw new \RuntimeException('Mentee not found.');
        }
        if ($mentee->status !== Journey::ACTIVE) {
            throw new \RuntimeException('This journey has ended and cannot be restarted.');
        }
        $responses = Response::where('mentee_id', $mentee->mentee_id)->get();
        if ($responses->isNotEmpty()) {
            $attempt = (int) ResponsesArchive::where('mentee_id', $mentee->mentee_id)->max('attempt_no') + 1;
            $archivedAt = now();
            foreach ($responses as $r) {
                ResponsesArchive::create([
                    'archive_id' => (string) Str::uuid(),
                    'mentee_id' => $r->mentee_id,
                    'day' => $r->day,
                    'q1' => $r->q1,
                    'q2' => $r->q2,
                    'q3' => $r->q3,
                    'other_reflections' => $r->other_reflections,
                    'remarks' => $r->remarks,
                    'submitted_at' => $r->submitted_at,
                    'attempt_no' => $attempt,
                    'archived_at' => $archivedAt,
                ]);
            }
            Response::where('mentee_id', $mentee->mentee_id)->delete();
        }
        $mentee->update(['start_date' => now()->toDateString()]);

        return ['ok' => true];
    }

    /** listMentors(token) */
    public function listMentors(array $args): array
    {
        $this->requireSession($args[0] ?? null);

        return [
            'ok' => true,
            'mentors' => Mentor::all()->map(fn ($m) => [
                'mentorId' => $m->mentor_id,
                'firstName' => $m->name,
                'email' => $m->email,
            ])->all(),
        ];
    }

    /** buildInfo() */
    public function buildInfo(array $args): array
    {
        return [
            'version' => (string) config('app.version', 'dev'),
            'mentorCount' => Mentor::count(),
        ];
    }

    /** getMessages(token) — inbox for the signed-in user; fetching marks read. */
    public function getMessages(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null);
        $msgs = Message::where('to_email', $session['email'])
            ->orderBy('created_at')
            ->get();
        foreach ($msgs as $m) {
            if (strtolower((string) $m->read_flag) !== 'yes') {
                $m->update(['read_flag' => 'yes']);
            }
        }

        return [
            'ok' => true,
            'messages' => $msgs->reverse()->map(fn ($m) => [
                'id' => $m->message_id,
                'from' => $m->from_email,
                'body' => $m->body,
                'createdAt' => $m->created_at?->toISOString(),
                'read' => strtolower((string) $m->read_flag) === 'yes',
            ])->values()->all(),
        ];
    }

    /** sendMessageToMentor(token, body) */
    public function sendMessageToMentor(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentee');
        $mentee = $this->menteeByEmail($session['email']);
        if (! $mentee) {
            throw new \RuntimeException('Mentee not found.');
        }
        $body = trim((string) ($args[1] ?? ''));
        if ($body === '') {
            throw new \InvalidArgumentException('Message cannot be empty.');
        }
        Message::create([
            'message_id' => (string) Str::uuid(),
            'from_email' => $session['email'],
            'to_email' => $mentee->mentor_email,
            'mentee_id' => $mentee->mentee_id,
            'body' => $body,
            'created_at' => now(),
            'read_flag' => 'no',
        ]);
        Mail::to($mentee->mentor_email)->send(new MessageMail($mentee->mentor_email, $mentee->name, $body));

        return ['ok' => true];
    }

    /** exportMyRecordCsv(token) — CSV of the signed-in mentee's own record. */
    public function exportMyRecordCsv(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentee');
        $mentee = $this->menteeByEmail($session['email']);
        if (! $mentee) {
            throw new \RuntimeException('Mentee not found.');
        }
        Journey::finalizeIfEnded($mentee);

        $responses = Response::where('mentee_id', $mentee->mentee_id)->get()->groupBy('mentee_id');
        $comments = MentorComment::where('mentee_id', $mentee->mentee_id)->get()
            ->groupBy(fn ($c) => $c->mentee_id.':'.$c->day);

        return [
            'ok' => true,
            'filename' => 'my-record-'.now()->toDateString().'.csv',
            'csv' => $this->recordsCsv(collect([$mentee]), $responses, $comments),
        ];
    }

    /** enrollBeyondSuccess(token) — record interest in the Beyond Success programme after completion. */
    public function enrollBeyondSuccess(array $args): array
    {
        $session = $this->requireSession($args[0] ?? null, 'mentee');
        $mentee = $this->menteeByEmail($session['email']);
        if (! $mentee) {
            throw new \RuntimeException('Mentee not found.');
        }
        $completion = JourneyCompletion::where('mentee_id', $mentee->mentee_id)->first();
        if (! $completion) {
            throw new \RuntimeException('No completed journey found for your account.');
        }
        if (strtolower((string) $completion->beyond_success_interested) !== 'yes') {
            $completion->update([
                'beyond_success_interested' => 'yes',
                'beyond_success_enrolled_at' => now(),
            ]);
        }

        return [
            'ok' => true,
            'enrolled' => true,
            'url' => 'https://olaarowolo.com/beyond-success',
        ];
    }
}

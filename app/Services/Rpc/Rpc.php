<?php

namespace App\Services\Rpc;

use App\Mail\MessageMail;
use App\Models\BackdateApproval;
use App\Models\Mentee;
use App\Models\Mentor;
use App\Models\Message;
use App\Models\SubmissionApproval;
use App\Support\Streaks;
use App\Support\Tokens;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

abstract class Rpc
{
    protected function requireSession(?string $token, ?string $role = null): array
    {
        $session = Tokens::verify($token);
        if (! $session) {
            throw new \RuntimeException('Session expired or invalid. Please sign in again.');
        }
        if ($role !== null && ($session['role'] ?? null) !== $role) {
            throw new \RuntimeException('Not authorized for this action.');
        }

        return $session;
    }

    protected function menteeByEmail(?string $email): ?Mentee
    {
        return $email ? Mentee::where('email', strtolower(trim($email)))->first() : null;
    }

    protected function mentorByEmail(?string $email): ?Mentor
    {
        return $email ? Mentor::where('email', strtolower(trim($email)))->first() : null;
    }

    protected function defaultMentorEmail(): string
    {
        return (string) config('services.default_mentor', 'olaarowolo.uk@gmail.com');
    }

    protected function appUrl(): string
    {
        return rtrim((string) config('app.url'), '/');
    }

    /**
     * Stores a message row for the recipient; when $alreadySent is false it
     * also emails the message (ported from notifyMentee).
     */
    protected function notifyMentee(string $fromEmail, string $toEmail, ?string $menteeId, string $body, bool $alreadySent = false): array
    {
        Message::create([
            'message_id' => (string) Str::uuid(),
            'from_email' => $fromEmail,
            'to_email' => $toEmail,
            'mentee_id' => $menteeId ?? '',
            'body' => $body,
            'created_at' => now(),
            'read_flag' => 'no',
        ]);
        if (! $alreadySent) {
            $fromName = $this->mentorByEmail($fromEmail)?->name ?? $fromEmail;
            Mail::to($toEmail)->send(new MessageMail($toEmail, $fromName, $body));
        }

        return ['ok' => true];
    }

    /** Days the mentee may still fill: unused backdate approvals, 0..40. */
    protected function approvedBackdates(string $menteeId): array
    {
        return BackdateApproval::query()
            ->where('mentee_id', $menteeId)
            ->get()
            ->filter(fn ($a) => strtolower((string) $a->used) !== 'yes')
            ->map(fn ($a) => (int) $a->day)
            ->filter(fn ($d) => $d >= 0 && $d <= Streaks::JOURNEY_DAYS)
            ->values()
            ->all();
    }

    /**
     * Submitted past days filled via a consumed backdate approval that still
     * need the mentor's post-submission approval (ported from
     * pendingSubmissionApprovals_).
     */
    protected function pendingSubmissionApprovals(string $menteeId, int $currentDay, array $completed): array
    {
        $approved = SubmissionApproval::query()
            ->where('mentee_id', $menteeId)
            ->get()
            ->filter(fn ($a) => strtolower((string) $a->approved) === 'yes')
            ->map(fn ($a) => (int) $a->day)
            ->flip();
        $backdated = BackdateApproval::query()
            ->where('mentee_id', $menteeId)
            ->get()
            ->filter(fn ($a) => strtolower((string) $a->used) === 'yes')
            ->map(fn ($a) => (int) $a->day)
            ->flip();
        $out = [];
        foreach (array_keys($completed) as $k) {
            $d = (int) $k;
            if ($d < $currentDay && isset($backdated[$d]) && ! isset($approved[$d])) {
                $out[] = $d;
            }
        }
        sort($out);

        return $out;
    }

    /** @param iterable $responses rows with submitted_at/updated_at */
    protected function lastActivity(iterable $responses): ?string
    {
        $last = null;
        foreach ($responses as $r) {
            $t = $r->updated_at ?? $r->submitted_at ?? null;
            if ($t && (! $last || $t->gt($last))) {
                $last = $t;
            }
        }

        return $last?->toISOString();
    }

    protected function byDay(iterable $responses): array
    {
        $byDay = [];
        foreach ($responses as $r) {
            $byDay[(int) $r->day] = $r;
        }

        return $byDay;
    }

    /**
     * Records CSV shared by the mentor and mentee exports: one row per
     * mentee-day response, plus a blank row for mentees without responses.
     * $responses is grouped by mentee_id; $comments by "menteeId:day".
     */
    protected function recordsCsv(iterable $mentees, iterable $responses, iterable $comments): string
    {
        $fh = fopen('php://temp', 'r+');
        fputcsv($fh, ['Mentee', 'Email', 'Status', 'Day', 'Q1', 'Q2', 'Q3', 'Other Reflections', 'Remarks', 'Submitted At', 'Mentor Comments']);

        foreach ($mentees as $m) {
            $rows = $responses->get($m->mentee_id, collect())->sortBy('day');
            if ($rows->isEmpty()) {
                fputcsv($fh, [$m->name, $m->email, $m->status, '', '', '', '', '', '', '', '']);
                continue;
            }
            foreach ($rows as $r) {
                $dayComments = $comments->get($m->mentee_id.':'.$r->day, collect())
                    ->map(fn ($c) => $c->text)->implode(' | ');
                fputcsv($fh, [
                    $m->name, $m->email, $m->status, (int) $r->day,
                    $r->q1, $r->q2, $r->q3, $r->other_reflections, $r->remarks,
                    $r->submitted_at?->toDateTimeString(), $dayComments,
                ]);
            }
        }

        rewind($fh);
        $csv = stream_get_contents($fh);
        fclose($fh);

        return $csv;
    }
}

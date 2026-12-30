<?php

namespace App\Support;

use App\Mail\CompletedMail;
use App\Mail\MentorCertificateMail;
use App\Models\Mentee;
use App\Models\JourneyCompletion;
use App\Models\Response;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * Side effects of a journey reaching its terminal 'completed' state:
 * records the completion with a unique certificate code and emails the
 * mentee their results, certificate link, and Beyond Success next step.
 * Idempotent – keyed on the unique journey_completions.mentee_id row.
 */
class Completion
{
    public static function handle(Mentee $mentee, bool $sendMail = true): ?JourneyCompletion
    {
        $existing = JourneyCompletion::where('mentee_id', $mentee->mentee_id)->first();
        if ($existing) {
            return $existing;
        }

        $responses = Response::where('mentee_id', $mentee->mentee_id)->get();
        $byDay = [];
        foreach ($responses as $r) {
            $byDay[(int) $r->day] = $r;
        }
        $stats = Streaks::compute($mentee->toArray(), $byDay);

        try {
            $completion = JourneyCompletion::create([
                'mentee_id' => $mentee->mentee_id,
                'days_done' => $stats['daysDone'],
                'longest_streak' => $stats['best'],
                'certificate_code' => self::newCertificateCode(),
                'certificate_issued_at' => now(),
                'created_at' => now(),
            ]);
        } catch (UniqueConstraintViolationException) {
            // Lost a finalize race: the concurrent request created the record
            // and queued the email, so just return its row.
            return JourneyCompletion::where('mentee_id', $mentee->mentee_id)->first();
        }

        if ($sendMail) {
            Mail::to($mentee->email)->queue(new CompletedMail(
                $mentee->email,
                $mentee->name,
                $stats['daysDone'],
                $stats['best'],
                self::certificateUrl($completion->certificate_code),
                $completion->certificate_code,
                Reminders::magicLink($mentee),
            ));
            Mail::to($mentee->mentor_email)->queue(new MentorCertificateMail(
                $mentee->mentor_email,
                $mentee->name,
                $stats['daysDone'],
                $stats['best'],
                self::certificateUrl($completion->certificate_code),
                $completion->certificate_code,
            ));
            $completion->update(['mentor_certificate_sent_at' => now()]);
        }

        return $completion;
    }

    public static function certificateUrl(string $code): string
    {
        return rtrim((string) config('app.url'), '/').'/certificate/'.urlencode($code);
    }

    private static function newCertificateCode(): string
    {
        do {
            $code = '40D-'.strtoupper(Str::random(8));
        } while (JourneyCompletion::where('certificate_code', $code)->exists());

        return $code;
    }
}

<?php

namespace App\Console\Commands;

use App\Mail\MentorCertificateMail;
use App\Models\JourneyCompletion;
use App\Support\Completion;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Mail;

/**
 * Sends a copy of the certificate to the mentor for every completed mentee
 * whose mentor has not been notified yet (mentor_certificate_sent_at is
 * null). New completions notify the mentor automatically inside
 * Completion::handle(); this command catches up existing records. Safe to
 * re-run – notified rows are skipped.
 */
#[Signature('app:send-mentor-certificates')]
#[Description('Send certificate copies to mentors for completed mentees not yet notified.')]
class SendMentorCertificates extends Command
{
    public function handle(): int
    {
        $sent = 0;
        $completions = JourneyCompletion::whereNull('mentor_certificate_sent_at')
            ->with('mentee')->get();

        foreach ($completions as $completion) {
            $mentee = $completion->mentee;
            if (! $mentee) {
                continue;
            }
            Mail::to($mentee->mentor_email)->queue(new MentorCertificateMail(
                $mentee->mentor_email,
                $mentee->name,
                $completion->days_done,
                $completion->longest_streak,
                Completion::certificateUrl($completion->certificate_code),
                $completion->certificate_code,
            ));
            $completion->update(['mentor_certificate_sent_at' => now()]);
            $sent++;
        }
        $this->info("Queued {$sent} mentor certificate email(s).");

        return self::SUCCESS;
    }
}

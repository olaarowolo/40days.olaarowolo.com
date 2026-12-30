<?php

namespace App\Console\Commands;

use App\Mail\CompletedMail;
use App\Mail\MentorCertificateMail;
use App\Models\JourneyCompletion;
use App\Support\Completion;
use App\Support\Reminders;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Mail;

/**
 * Sends a copy of the certificate to the mentor for completed mentees.
 * Without options it only notifies mentors not yet notified
 * (mentor_certificate_sent_at is null) – new completions notify
 * automatically inside Completion::handle(). Use --force to resend to
 * already-notified mentors, --resend-mentee to also queue the mentee's
 * own completion email, and an optional mentee_id to target one mentee.
 */
#[Signature('app:send-mentor-certificates
    {--force : Resend to mentors even if already notified}
    {--resend-mentee : Also queue the completion email to the mentee}
    {mentee_id? : Only process this mentee}')]
#[Description('Send certificate copies to mentors for completed mentees.')]
class SendMentorCertificates extends Command
{
    public function handle(): int
    {
        $query = JourneyCompletion::query()->with('mentee');
        if ($menteeId = $this->argument('mentee_id')) {
            $query->where('mentee_id', $menteeId);
        }
        if (! $this->option('force')) {
            $query->whereNull('mentor_certificate_sent_at');
        }
        $completions = $query->get();

        if ($completions->isEmpty()) {
            $this->warn('No matching completions found.');

            return self::SUCCESS;
        }

        $sent = 0;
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
            if ($this->option('resend-mentee')) {
                Mail::to($mentee->email)->queue(new CompletedMail(
                    $mentee->email,
                    $mentee->name,
                    $completion->days_done,
                    $completion->longest_streak,
                    Completion::certificateUrl($completion->certificate_code),
                    $completion->certificate_code,
                    Reminders::magicLink($mentee),
                ));
            }
            $sent++;
        }
        $this->info("Queued {$sent} mentor certificate email(s)".($this->option('resend-mentee') ? " plus {$sent} mentee completion email(s)" : '').'.');

        return self::SUCCESS;
    }
}

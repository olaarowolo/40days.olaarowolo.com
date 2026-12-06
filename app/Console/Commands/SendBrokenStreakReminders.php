<?php

namespace App\Console\Commands;

use App\Mail\StreakBrokenMail;
use App\Models\Mentee;
use App\Support\Journey;
use App\Support\Reminders;
use App\Support\Streaks;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Mail;

#[Signature('app:send-broken-streak-reminders {hours : Hours left before end of day (6, 3 or 1)}')]
#[Description('Email the escalating recovery reminder to mentees whose streak is broken.')]
class SendBrokenStreakReminders extends Command
{
    public function handle(): int
    {
        $hours = (int) $this->argument('hours');
        $sent = 0;
        foreach (Mentee::all() as $mentee) {
            if (Journey::finalizeIfEnded($mentee) || $mentee->status !== Journey::ACTIVE) {
                continue;
            }
            $stats = Streaks::compute($mentee->toArray(), Reminders::byDay($mentee));
            if (! $stats['broken']) {
                continue;
            }
            Mail::to($mentee->email)->queue(new StreakBrokenMail(
                $mentee->email,
                $mentee->name,
                $stats['daysDone'],
                Reminders::magicLink($mentee),
                $hours
            ));
            $sent++;
        }
        $this->info("Queued {$sent} broken-streak reminder(s) ({$hours}h).");

        return self::SUCCESS;
    }
}

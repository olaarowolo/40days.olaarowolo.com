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

#[Signature('app:send-streak-broken-notification')]
#[Description('Email the terminal broken-streak email (01:00) to mentees whose streak is broken.')]
class SendStreakBrokenNotification extends Command
{
    public function handle(): int
    {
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
                Reminders::magicLink($mentee)
            ));
            $sent++;
        }
        $this->info("Queued {$sent} streak-broken notification(s).");

        return self::SUCCESS;
    }
}

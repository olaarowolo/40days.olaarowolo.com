<?php

namespace App\Console\Commands;

use App\Mail\ReminderMail;
use App\Models\Mentee;
use App\Support\Journey;
use App\Support\Reminders;
use App\Support\Streaks;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Mail;

#[Signature('app:send-daily-reminders')]
#[Description('Email the 08:00 daily reminder to every mentee whose streak is not broken.')]
class SendDailyReminders extends Command
{
    public function handle(): int
    {
        $sent = 0;
        foreach (Mentee::all() as $mentee) {
            if (Journey::finalizeIfEnded($mentee) || $mentee->status !== Journey::ACTIVE) {
                continue;
            }
            $byDay = Reminders::byDay($mentee);
            $stats = Streaks::compute($mentee->toArray(), $byDay);
            if ($stats['broken']) {
                continue;
            }
            Mail::to($mentee->email)->queue(new ReminderMail(
                $mentee->email,
                $mentee->name,
                $stats['current'],
                $stats['daysDone'],
                Reminders::magicLink($mentee)
            ));
            $sent++;
        }
        $this->info("Queued {$sent} daily reminder(s).");

        return self::SUCCESS;
    }
}

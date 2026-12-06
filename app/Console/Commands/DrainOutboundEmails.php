<?php

namespace App\Console\Commands;

use App\Mail\ReminderMail;
use App\Mail\StreakBrokenMail;
use App\Models\Mentee;
use App\Models\OutboundEmail;
use App\Support\Reminders;
use App\Support\Streaks;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Mail;

/**
 * Sends rows written to outbound_emails by the Rust streak-worker (or any
 * external job) through the Laravel mailer. Batch size is capped per run so
 * a cron invocation stays short on shared hosting.
 */
#[Signature('app:drain-outbound-emails {--limit=100}')]
#[Description('Send pending rows from outbound_emails (written by the Rust worker).')]
class DrainOutboundEmails extends Command
{
    public function handle(): int
    {
        $rows = OutboundEmail::query()
            ->whereNull('sent_at')
            ->orderBy('created_at')
            ->limit((int) $this->option('limit'))
            ->get();
        $sent = 0;
        foreach ($rows as $row) {
            try {
                $this->send($row);
                $row->update(['sent_at' => now(), 'last_error' => null]);
                $sent++;
            } catch (\Throwable $e) {
                $row->update(['last_error' => substr($e->getMessage(), 0, 500)]);
            }
        }
        $this->info("Sent {$sent} outbound email(s).");

        return self::SUCCESS;
    }

    private function send(OutboundEmail $row): void
    {
        $payload = $row->payload ?? [];
        $mentee = Mentee::where('email', strtolower($row->to_email))->first();
        if (! $mentee) {
            throw new \RuntimeException('No mentee account for '.$row->to_email);
        }
        $stats = Streaks::compute($mentee->toArray(), Reminders::byDay($mentee));
        $link = Reminders::magicLink($mentee);
        match ($row->kind) {
            'daily_reminder' => Mail::to($row->to_email)->queue(new ReminderMail(
                $row->to_email,
                $payload['name'] ?? $mentee->name,
                $stats['current'],
                $stats['daysDone'],
                $link
            )),
            'broken_streak' => Mail::to($row->to_email)->queue(new StreakBrokenMail(
                $row->to_email,
                $payload['name'] ?? $mentee->name,
                $stats['daysDone'],
                $link,
                (int) ($payload['hours'] ?? 0) ?: null
            )),
            'streak_broken' => Mail::to($row->to_email)->queue(new StreakBrokenMail(
                $row->to_email,
                $payload['name'] ?? $mentee->name,
                $stats['daysDone'],
                $link
            )),
            default => throw new \RuntimeException('Unknown kind '.$row->kind),
        };
    }
}

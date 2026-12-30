<?php

namespace App\Console\Commands;

use App\Models\Mentee;
use App\Support\Completion;
use App\Support\Journey;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

/**
 * One-off backfill: mentees whose journey reached 'completed' before the
 * completion flow existed get their certificate record and completion email.
 * Safe to re-run – Completion::handle() is idempotent. Delisted mentees are
 * skipped. Use --no-mail to create records silently (e.g. to review
 * certificates first and send emails in a later run by deleting records).
 */
#[Signature('app:backfill-completions {--no-mail : Create records without queueing completion emails.}')]
#[Description('Create certificates and queue completion emails for already-completed mentees.')]
class BackfillCompletions extends Command
{
    public function handle(): int
    {
        $created = 0;
        foreach (Mentee::where('status', Journey::COMPLETED)->get() as $mentee) {
            $completion = Completion::handle($mentee, ! $this->option('no-mail'));
            if ($completion?->wasRecentlyCreated) {
                $created++;
            }
        }
        $this->info("Backfilled {$created} completion(s).");

        return self::SUCCESS;
    }
}

<?php

namespace App\Support;

use App\Models\Mentee;
use App\Models\Response;
use App\Models\ResponsesArchive;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * Journey lifecycle: every journey runs 40 days from start_date, then ends.
 * When it ends, the attempt is snapshotted into responses_archive and the
 * mentee moves to a terminal state: 'completed' (window elapsed) or
 * 'delisted' (mentor removed them, PIN-confirmed).
 */
class Journey
{
    public const ACTIVE = 'active';

    public const COMPLETED = 'completed';

    public const DELISTED = 'delisted';

    /** Whether the 40-day window has fully elapsed (day 40's date has passed). */
    public static function hasEnded(Mentee $mentee): bool
    {
        $start = Streaks::parseStartDate($mentee->start_date);
        if (! $start) {
            return false;
        }

        return Carbon::today()->greaterThan($start->copy()->addDays(Streaks::JOURNEY_DAYS));
    }

    /**
     * Snapshot all live responses into responses_archive as a new attempt.
     * Live responses are kept so the mentee and mentor can still read them.
     */
    public static function archive(Mentee $mentee): void
    {
        $responses = Response::where('mentee_id', $mentee->mentee_id)->get();
        if ($responses->isEmpty()) {
            return;
        }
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
    }

    /** End the journey now with the given terminal status. */
    public static function end(Mentee $mentee, string $status): void
    {
        self::archive($mentee);
        $mentee->update(['status' => $status, 'ended_at' => now()]);
    }

    /**
     * Lazily close an active journey whose window has elapsed. Idempotent.
     * Returns true when the mentee ended up in a terminal state.
     */
    public static function finalizeIfEnded(Mentee $mentee): bool
    {
        if ($mentee->status !== self::ACTIVE || ! self::hasEnded($mentee)) {
            return $mentee->status !== self::ACTIVE;
        }
        self::end($mentee, self::COMPLETED);
        Completion::handle($mentee);

        return true;
    }
}

<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/**
 * Streak and journey-day math, ported 1:1 from the Apps Script
 * computeStreaks_ / isStreakBroken_ / currentDayFromStart_ / feCalendarStats_.
 */
class Streaks
{
    public const JOURNEY_DAYS = 40;

    /** @return array{current: int, best: int, daysDone: int, broken: bool} */
    public static function compute(array $mentee, array $byDay): array
    {
        $daysDone = count($byDay);
        $best = 0;
        $run = 0;
        for ($d = 0; $d <= self::JOURNEY_DAYS; $d++) {
            if (! empty($byDay[$d])) {
                $run++;
                $best = max($best, $run);
            } else {
                $run = 0;
            }
        }

        $start = self::startMidnight($mentee);
        $today = Carbon::today();
        $current = 0;
        for ($c = 0; $c <= self::JOURNEY_DAYS; $c++) {
            $dayDate = $start->copy()->addDays($c);
            if ($dayDate->lessThanOrEqualTo($today)) {
                if (! empty($byDay[$c])) {
                    $current++;
                } elseif (! $dayDate->isSameDay($today)) {
                    $current = 0;
                    break;
                }
            }
        }

        return [
            'current' => min($current, self::JOURNEY_DAYS),
            'best' => min($best, self::JOURNEY_DAYS),
            'daysDone' => min($daysDone, self::JOURNEY_DAYS),
            'broken' => self::isBroken($mentee, $byDay),
        ];
    }

    /** Longest run of consecutive day numbers, capped at JOURNEY_DAYS. */
    public static function bestRun(iterable $days): int
    {
        $set = [];
        foreach ($days as $d) {
            $set[(int) $d] = true;
        }
        $keys = array_keys($set);
        sort($keys);
        $best = 0;
        $run = 0;
        $prev = null;
        foreach ($keys as $d) {
            $run = ($prev !== null && $d === $prev + 1) ? $run + 1 : 1;
            $best = max($best, $run);
            $prev = $d;
        }

        return min($best, self::JOURNEY_DAYS);
    }

    public static function isBroken(array $mentee, array $byDay): bool
    {
        $start = self::startMidnight($mentee);
        $today = Carbon::today();
        for ($c = 0; $c <= self::JOURNEY_DAYS; $c++) {
            $dayDate = $start->copy()->addDays($c);
            if ($dayDate->lessThan($today) && ! $dayDate->isSameDay($today) && empty($byDay[$c])) {
                return true;
            }
        }

        return false;
    }

    public static function currentDayFromStart(array $mentee): int
    {
        $start = self::startMidnight($mentee);
        $today = Carbon::today();
        $diff = $start->diffInDays($today, false);

        return (int) max(0, min(self::JOURNEY_DAYS, $diff));
    }

    /**
     * Calendar-streak stats keyed by submission date (not journey day):
     * current consecutive-day run ending today/yesterday, longest run,
     * and the last submission date as Y-m-d.
     *
     * @param  iterable  $responses  rows with submitted_at
     * @return array{current: int, longest: int, lastKey: ?string, todayKey: string}
     */
    public static function calendarStats(iterable $responses): array
    {
        $set = [];
        foreach ($responses as $r) {
            $submitted = $r['submitted_at'] ?? $r['SubmittedAt'] ?? null;
            if ($submitted instanceof \DateTimeInterface) {
                $set[$submitted->format('Y-m-d')] = true;
            } elseif (is_string($submitted) && $submitted !== '' && ($t = strtotime($submitted)) !== false) {
                $set[date('Y-m-d', $t)] = true;
            }
        }
        $keys = array_keys($set);
        sort($keys);
        $longest = 0;
        $run = 0;
        $prev = null;
        foreach ($keys as $k) {
            if ($prev !== null && (strtotime($k) - strtotime($prev)) === 86400) {
                $run++;
            } else {
                $run = 1;
            }
            $longest = max($longest, $run);
            $prev = $k;
        }
        $today = Carbon::today();
        $todayKey = $today->format('Y-m-d');
        $current = 0;
        $cursor = isset($set[$todayKey]) ? $today : $today->copy()->subDay();
        if (isset($set[$cursor->format('Y-m-d')])) {
            $current = 1;
            $c = $cursor->copy()->subDay();
            while (isset($set[$c->format('Y-m-d')])) {
                $current++;
                $c->subDay();
            }
        }
        $lastKey = $keys ? $keys[count($keys) - 1] : null;

        return [
            'current' => min($current, self::JOURNEY_DAYS),
            'longest' => min($longest, self::JOURNEY_DAYS),
            'lastKey' => $lastKey,
            'todayKey' => $todayKey,
        ];
    }

    /**
     * Parses a start date. 'YYYY-MM-DD' is interpreted as timezone midnight
     * (never UTC) so the day count does not shift a day in timezones behind
     * UTC. Returns null for unparseable input.
     */
    public static function parseStartDate(mixed $v): ?Carbon
    {
        if ($v instanceof \DateTimeInterface) {
            return Carbon::instance(Carbon::parse($v))->startOfDay();
        }
        $s = trim((string) ($v ?? ''));
        if ($s === '') {
            return null;
        }
        if (preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $s, $m)) {
            return Carbon::create((int) $m[1], (int) $m[2], (int) $m[3], 0, 0, 0);
        }
        $d = strtotime($s);

        return $d === false ? null : Carbon::createFromTimestamp($d)->startOfDay();
    }

    private static function startMidnight(array $mentee): Carbon
    {
        $start = self::parseStartDate($mentee['start_date'] ?? $mentee['StartDate'] ?? null)
            ?? Carbon::today();

        return $start->startOfDay();
    }
}

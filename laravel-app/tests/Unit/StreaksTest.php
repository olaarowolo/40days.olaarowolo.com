<?php

namespace Tests\Unit;

use App\Support\Pins;
use App\Support\Streaks;
use App\Support\Tokens;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class StreaksTest extends TestCase
{
    public function test_compute_counts_days_done_and_best_run(): void
    {
        $today = Carbon::today();
        $mentee = ['start_date' => $today->toDateString()];
        $byDay = [0 => true, 1 => true, 2 => true, 5 => true];
        $stats = Streaks::compute($mentee, $byDay);

        $this->assertSame(4, $stats['daysDone']);
        $this->assertSame(3, $stats['best']);
        $this->assertFalse($stats['broken']);
    }

    public function test_missing_today_does_not_break_current_streak(): void
    {
        $today = Carbon::today();
        $mentee = ['start_date' => $today->copy()->subDays(3)->toDateString()];
        // days 0..2 done, day 3 = today not yet submitted
        $byDay = [0 => true, 1 => true, 2 => true];
        $stats = Streaks::compute($mentee, $byDay);

        $this->assertSame(3, $stats['current']);
        $this->assertFalse($stats['broken']);
    }

    public function test_missing_past_day_breaks_streak(): void
    {
        $today = Carbon::today();
        $mentee = ['start_date' => $today->copy()->subDays(3)->toDateString()];
        $byDay = [0 => true, 2 => true];
        $stats = Streaks::compute($mentee, $byDay);

        $this->assertTrue($stats['broken']);
        $this->assertSame(0, $stats['current']);
    }

    public function test_current_day_is_clamped_to_journey(): void
    {
        $mentee = ['start_date' => Carbon::today()->subDays(100)->toDateString()];
        $this->assertSame(40, Streaks::currentDayFromStart($mentee));

        $mentee2 = ['start_date' => Carbon::today()->toDateString()];
        $this->assertSame(0, Streaks::currentDayFromStart($mentee2));
    }

    public function test_date_only_start_is_parsed_as_local_midnight(): void
    {
        $d = Streaks::parseStartDate('2026-03-05');
        $this->assertNotNull($d);
        $this->assertSame('2026-03-05', $d->toDateString());
        $this->assertTrue($d->isStartOfDay());
        $this->assertNull(Streaks::parseStartDate('not a date'));
    }

    public function test_calendar_stats_current_and_longest_runs(): void
    {
        $today = Carbon::today();
        $responses = [];
        foreach ([0, 1, 3] as $back) {
            $responses[] = ['submitted_at' => $today->copy()->subDays($back)->toDateString()];
        }
        $cal = Streaks::calendarStats($responses);

        $this->assertSame(2, $cal['current']);
        $this->assertSame(2, $cal['longest']);
        $this->assertSame($today->copy()->subDays(0)->toDateString(), $cal['lastKey']);
        $this->assertSame($today->toDateString(), $cal['todayKey']);
    }

    public function test_pin_hash_matches_apps_script_formula(): void
    {
        config(['services.auth_pepper' => 'pepper']);
        $cred = Pins::hash('1234', 'salt');
        $this->assertSame(hash('sha256', 'salt:1234:pepper'), $cred['hash']);
        $this->assertTrue(Pins::verify('1234', 'salt', $cred['hash']));
        $this->assertFalse(Pins::verify('9999', 'salt', $cred['hash']));
    }

    public function test_token_round_trip_and_expiry(): void
    {
        config(['services.auth_pepper' => 'pepper']);
        $token = Tokens::issue('a@b.co', 'mentee', 60);
        $payload = Tokens::verify($token);
        $this->assertSame('a@b.co', $payload['email']);
        $this->assertSame('mentee', $payload['role']);
        $this->assertNull(Tokens::verify($token.'x'));
        $this->assertNull(Tokens::verify(Tokens::issue('a@b.co', 'mentee', -1)));
    }
}

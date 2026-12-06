<?php

use Illuminate\Support\Facades\Schedule;

// Daily reminders and escalating broken-streak nudges (ported from the
// Apps Script time-based triggers).
Schedule::command('app:send-daily-reminders')->dailyAt('08:00');
Schedule::command('app:send-broken-streak-reminders', ['hours' => 6])->dailyAt('18:00');
Schedule::command('app:send-broken-streak-reminders', ['hours' => 3])->dailyAt('21:00');
Schedule::command('app:send-broken-streak-reminders', ['hours' => 1])->dailyAt('23:00');
Schedule::command('app:send-streak-broken-notification')->dailyAt('01:00');

// Shared-hosting friendly queue processing: no long-running worker, drain the
// database queue every minute; the Rust worker's outbound rows every 5.
Schedule::command('queue:work --stop-when-empty')->everyMinute()->withoutOverlapping();
Schedule::command('app:drain-outbound-emails')->everyFiveMinutes()->withoutOverlapping();

# streak-worker

Optional Rust CLI worker for the 40 Days Tracker. It connects directly to the
app's MySQL database and offloads CPU-heavy batch jobs (streak recomputation,
word aggregation, reminder enqueueing) from the Laravel PHP process.

**This worker is optional.** Laravel implements all three jobs in PHP and
handles everything on its own; use this binary only when the host can execute
binaries and you want the batch work to run outside the web request cycle.
If the host cannot run binaries, skip it entirely — nothing in the app
depends on it.

## Usage

```
streak-worker <job>
```

Jobs:

| Job                 | What it does |
|---------------------|--------------|
| `recompute-streaks` | Recomputes `days_done`, `current_streak`, `best_streak`, `broken` for every mentee and upserts them into `streak_stats` with `computed_at = NOW()`. |
| `aggregate-words`   | Counts whitespace-separated tokens across `q1`, `q2`, `q3`, `other_reflections` of all responses per mentee and upserts `streak_stats.words_total` (streak columns are zero-filled when the row does not exist yet). |
| `enqueue-reminders` | Recomputes the `broken` check in-process (same semantics as `recompute-streaks`) and inserts one `outbound_emails` row per non-broken mentee: `kind = 'daily_reminder'`, `to_email` = mentee email, `payload` = `{"email": ..., "name": ...}`. Laravel picks these up and sends them. |

## Environment

| Variable              | Required | Default | Description |
|-----------------------|----------|---------|-------------|
| `DATABASE_URL`        | yes      | —       | MySQL connection string, e.g. `mysql://user:pass@host:3306/dbname` |
| `STREAK_WORKER_DAYS`  | no       | `40`    | Highest tracked day index; streak math runs over days `0..=N` |

The database tables (`mentees`, `responses`, `streak_stats`, `outbound_emails`)
are created by Laravel migrations — the worker never creates or alters them.

## Streak semantics

Day `c` (0-indexed) of a mentee corresponds to `start_date + c days`.
- `days_done`: number of distinct response days.
- `best_streak`: longest run of consecutive days present.
- `current_streak`: consecutive days answered up to today; a missing day
  strictly before today resets it to 0, a missing *today* does not (the day is
  still in progress).
- `broken`: true if any day whose date is strictly before today has no response.

## Cron examples

```cron
# Recompute streaks every night at 00:15
15 0 * * *  DATABASE_URL="mysql://user:pass@localhost/tracker" /usr/local/bin/streak-worker recompute-streaks

# Aggregate word counts every night at 00:30
30 0 * * *  DATABASE_URL="mysql://user:pass@localhost/tracker" /usr/local/bin/streak-worker aggregate-words

# Queue reminder emails daily at 07:00
0 7 * * *   DATABASE_URL="mysql://user:pass@localhost/tracker" /usr/local/bin/streak-worker enqueue-reminders
```

Each run ends with a one-line summary, e.g. `recomputed 42 mentees`.

## Build

```
cargo build --release
```

# Laravel + Rust Plan — 40 Days Tracker

## Reality check on shared hosting
Shared hosts run PHP only. Laravel needs PHP 8.1+, Composer, and a writable
storage/ + bootstrap/cache/. Rust binaries can run only if the host allows
executing uploaded binaries (rare on shared hosting). Plan accordingly:
- Laravel: primary web app + API + email + auth + queues (database driver).
- Rust: optional CLI microservice for heavy jobs (streak recompute, bulk
  reminder dispatch). Deploy it only where the host permits; otherwise skip
  and keep the logic in Laravel/PHP.

## Architecture
```
[ Browser ] -> [ Laravel (PHP-FPM on shared host) ] -> [ MySQL ]
                       |                                   ^
                       v                                   |
                [ Rust worker (optional, VPS/cron) ] --------+
```
- Laravel handles HTTP, Blade/Inertia frontend, auth, email (Laravel Mail +
  SMTP), queues (database driver), cron via `schedule:run`.
- Rust handles CPU-heavy batch work: nightly streak recompute, bulk email
  enqueue, word-count aggregation. Communicates via a shared MySQL table
  (job queue) or an HTTP endpoint.

## Phase 1 — Laravel app (shared host)
- `composer create-project laravel/laravel 40days`
- Models: Mentee, Mentor, Response, Comment, BackdateApproval,
  SubmissionApproval, Message, Invite (Eloquent, one per Sheet tab).
- Migrations: snake_case columns, indexes on (mentee_id, day), (mentor_email).
- Auth: Laravel Breeze (Blade) for session auth; roles via middleware
  (mentor/mentee).
- API: keep JSON routes matching the existing `api.*` JS shape so the
  frontend needs minimal changes.
- Email: Mailable classes porting emailShell_/emailButton_ templates;
  SMTP via config/mail.php.
- Queue: database driver; `php artisan queue:work` only if the host allows
  a long-running process, else use `queue:listen` via cron every minute.
- Scheduler: `app/Console/Kernel.php` replacing Apps Script triggers:
  08:00 sendDailyReminders, 18:00 6h, 21:00 3h, 23:00 1h, 01:00 broken.

## Phase 2 — Rust worker (optional)
- Cargo project `streak-worker` with crates: sqlx (MySQL), tokio, serde.
- Jobs: recompute streaks for all mentees; aggregate word counts per day;
  enqueue reminder emails into the Laravel `jobs` table.
- Build: `cargo build --release` → single binary.
- Deploy: copy binary to a VPS or a host that allows exec; cron invokes it.
- On shared hosting without exec: skip Rust; Laravel handles everything.

## Phase 3 — Frontend
- Keep existing static HTML/CSS/JS; point fetch() at Laravel routes.
- Or adopt Inertia.js + Vue/React (requires Node build — only if the host
  supports Node or you build locally and upload assets).

## Phase 4 — Cutover
- Export Sheets → CSV → seed MySQL.
- Deploy Laravel via FTP/Git to shared host; run migrations.
- Point domain; test auth, submissions, emails, cron.
- Freeze Apps Script; final sync; decommission.

## Shared-hosting constraints
- No long-running queue workers → use cron-driven `queue:work --stop-when-empty`.
- No Node → build assets locally, upload `public/build`.
- No Rust exec → skip the worker or move to a VPS.
- Composer must run locally if the host blocks it.EOF
echo done
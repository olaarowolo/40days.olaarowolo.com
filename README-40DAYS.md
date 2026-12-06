# 40 Days Tracker — Laravel port

Implementation of `../migration/LARAVEL_RUST_PLAN.md`: the Apps Script
backend (`../code.gs`) moved to Laravel + MySQL; the Apps Script triggers moved
to the scheduler; an optional Rust worker handles batch jobs.

## Layout

- `app/Http/Controllers/Api/RpcController.php` — one JSON-RPC endpoint,
  `POST /api/server/{function}`, exposing the exact function names the
  front-end already calls (`loginWithPin`, `getMenteeProgress`, ...). Bodies
  are the positional argument arrays; every response is `{ok, ...}` or
  `{ok: false, error}`.
- `app/Services/Rpc/*` — the ported handlers (auth, mentee, mentor).
- `app/Support/*` — `Tokens` (stateless signed sessions, 6h / 30d),
  `Pins` (sha256(salt:pin:pepper), byte-compatible with the Sheets data),
  `Lockout` (5 failures -> 15 min), `PinReset` (emailed temp PIN),
  `Streaks` (streak + journey-day math), `Reminders`.
- `app/Mail/*` — the nine emails, HTML ported verbatim from
  `emailShell_`/`emailButton_` and friends (`app/Support/EmailShell.php`).
- `app/Console/Commands/*` — reminders, broken-streak nudges, outbound
  drain, Sheets CSV import.
- `resources/views/app.blade.php` — the full front-end; its `callServer`
  uses `window.HTTP_API_BASE` (POST to Laravel) and falls back to
  `google.script.run` / local storage elsewhere.

## Shared-hosting deployment

1. `composer install` locally (hosts usually block it), upload the tree.
2. Set `.env`: MySQL credentials, `MAIL_MAILER=smtp` + SMTP credentials,
   `APP_URL` (used in every email link), `AUTH_PEPPER` (keep stable),
   `DEFAULT_MENTOR`, `QUEUE_CONNECTION=database`, `CACHE_STORE=database`.
3. `php artisan migrate --force`.
4. Cron, one line per host panel:
   `* * * * php /path/artisan schedule:run`
   The schedule covers the five reminder jobs (08:00, 18:00, 21:00, 23:00,
   01:00), `queue:work --stop-when-empty` every minute, and the outbound
   drain every 5 minutes.

## Cutover from Sheets

1. In the spreadsheet: File -> Download -> CSV for each tab, files named
   `Mentees.csv`, `Mentors.csv`, `Responses.csv`, `BlackPage.csv`,
   `MentorComments.csv`, `Invites.csv`, `BackdateApprovals.csv`,
   `SubmissionApprovals.csv`, `Messages.csv`, `ResponsesArchive.csv`.
2. `php artisan app:import-sheets-csv /path/to/csv-dir`
   IDs, PIN hashes and salts are preserved; nobody's PIN changes.
3. Point the domain, test auth/submissions/emails/cron, freeze the Apps
   Script, final CSV re-import, decommission.

## Optional Rust worker

See `../streak-worker/README.md`. When the host cannot execute binaries,
skip it — Laravel's own commands produce identical emails. When used,
point `DATABASE_URL` at the app database and cron
`streak-worker recompute-streaks` / `aggregate-words` / `enqueue-reminders`;
rows land in `outbound_emails` and are drained by Laravel.

## Tests

```sh
php artisan test
```

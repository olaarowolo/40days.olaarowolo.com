# Migration Plan — 40 Days Tracker → Shared Hosting (PHP)

## Stack
- Backend: PHP 8.x (CodeIgniter 4 or plain MVC) on shared hosting
- Database: MySQL (migrate from Google Sheets)
- Frontend: existing static HTML/CSS/JS served from `public_html`
- Email: PHPMailer over SMTP (host-provided) instead of GmailApp
- Auth: session-based (PHP `$_SESSION`) replacing token-based sessions
- Cron: hosting cron jobs replacing Apps Script time triggers

## Target folder layout
```
migration/
  PLAN.md            (this file)
  schema.sql         (MySQL DDL, one table per Sheet tab)
  config.sample.php  (DB + SMTP credentials template)
public_html/         (deployed app)
  index.html, code... (existing frontend, JS calls PHP endpoints)
api/                 (PHP endpoints replacing google.script.run actions)
```

## Phase 1 — Database (Sheets → MySQL)
One table per tab in CONFIG.TABS:
- Mentees, Mentors, Responses, BlackPage, MentorComments, Invites, BackdateApprovals, SubmissionApprovals, Messages, ResponsesArchive
- Convert column headers to snake_case columns with proper types (VARCHAR, INT, DATETIME, TEXT).
- Add indexes: Mentees(MentorEmail), Responses(MenteeId, Day), BackdateApprovals(MenteeId, Day, Used).
- Write `schema.sql` and a one-time import script reading the exported Sheet CSVs.
- Keep `StartDate` as DATE; `SubmittedAt`/`CreatedAt` as DATETIME.

## Phase 2 — Backend (code.gs → PHP)
Map each Apps Script action to a PHP endpoint under `api/`:
- Auth: signIn, signUp, signOut, requestPinReset, changePin (replace PIN hashing with password_hash/password_verify)
- Mentee: getProgress, getDay, saveDay (with backdate-approval consumption), getBlackPage, shareBlackPage
- Mentor: listMentees, getMenteeRecord, addComment, saveMentorRemark, approveBackdate, approveSubmission, setStartDate, reassignMentee
- Messages: getMessages, sendMessage
- Utility: buildInfo, install triggers → cron
Replace `google.script.run` in index.html with fetch() to `api/*.php` (JSON in/out), preserving the existing `api.*` JS object shape so the UI keeps working.
Replace token auth with PHP sessions + CSRF tokens.

## Phase 3 — Email (GmailApp → SMTP)
- Port `emailShell_`, `emailButton_`, `emailLogin_`, `emailInvite_`, `emailReminder_`, `emailMentorActivity_`, `emailWelcome_`, `emailPinLocked_`, `emailPinReset_`, `emailMessage_`, `emailStreakBroken_` to PHP (HTML strings + PHPMailer).
- Move the Dr Arowolo logo header into the shared PHP shell.
- Configurable SMTP (host/port/user/pass) via `config.php` (not committed).

## Phase 4 — Cron (triggers → hosting cron)
Replace Apps Script time-based triggers with hosting cron jobs:
- Daily 08:00 → `sendDailyReminders` (skip broken streaks)
- 18:00 → `sendBrokenStreakReminder6h`
- 21:00 → `sendBrokenStreakReminder3h`
- 23:00 → `sendBrokenStreakReminder1h`
- 01:00 → `sendStreakBrokenNotification` (terminal broken email)
Each cron entry calls a PHP CLI script (`cron/reminders.php --tier=...`).

## Phase 5 — Frontend adjustments
- Update `api.*` to fetch PHP endpoints; keep response shapes identical.
- Replace magic-link invites with signed URLs (HMAC) validated server-side.
- Keep all existing UI (header, activity grid, collapsible submissions, mentor-only gating).

## Phase 6 — Cutover
1. Export Sheets to CSV → import into MySQL.
2. Deploy PHP to shared host, point DNS, test end-to-end.
3. Freeze Apps Script writes; final sync of Responses/Comments.
4. Switch DNS; monitor logs for 1 week.
5. Decommission Apps Script after verification.

## Risks / notes
- Shared hosting may lack Composer; bundle PHPMailer manually or use a host-provided mail function.
- File uploads (none currently) not needed.
- Back up the Sheet before cutover.
- PIN hashing: migrate existing hashes or force a one-time PIN reset.
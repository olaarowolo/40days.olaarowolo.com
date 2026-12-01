# Implementation Plan  –  40 Days Purpose Driven Life Tracker

Derived from `PROMPT.md`. Goal: a deployable, dependency-free Google Apps Script web app (single-file frontend + `code.gs` backend + Sheets storage) that guides multiple mentees through a 40-day devotional with mentor review, streaks, invites, and a shared Black Page.

## Assumptions
- "40 days" = fixed 40-day journey; day index derived from `StartDate` + calendar days.
- Email sending uses `MailApp.sendEmail` (no external service/keys).
- Standalone preview uses `localStorage` and a mock backend that mirrors `google.script.run` method names.
- HMAC/SHA-256 via Apps Script `Utilities.computeHmacSha256` / `computeDigest`; no plaintext PINs stored.
- `DEFAULT_MENTOR` is a configurable constant in `code.gs` (set during setup).

## Deliverables
1. `code.gs`  –  backend (V8).
2. `index.html`  –  single-file frontend (vanilla JS, runs in GAS + standalone).
3. `appsscript.json`  –  manifest (anonymous web app, required scopes).
4. `README.md`  –  setup, deploy, usage.
5. `architecture.md`  –  Mermaid flow diagram.

## Phase 0  –  Repo scaffold
- Create the 5 files at repo root.
- Add `appsscript.json` with `timeZone`, `dependencies`, `webapp` (`access: ANYONE_ANONYMOUS`, `executeAs: USER_DEPLOYING`), and OAuth scopes (`spreadsheets`, `script.scriptapp`, `send_mail`, `userinfo.email`).
- Define design tokens (CSS variables) in `index.html` `:root` before any component CSS.

## Phase 1  –  Backend data layer (`code.gs`)
- `setup()`: create/cache `SPREADSHEET_ID` in Script Properties; create tabs `Mentees, Mentors, Responses, BlackPage, MentorComments, Invites` with header rows; seed `DEFAULT_MENTOR`.
- Schema helpers: `getSheet_(name)`, `readAll_(name)`, `appendRow_`, `updateRow_`, header maps → object rows.
- Config/constants: `DEFAULT_MENTOR`, `SESSION_TTL_MS` (~6h), `MAGIC_TTL_MS` (15m), `INVITE_TTL_MS` (7d), `PEPPER` from Script Properties (random per deploy, never in code).
- Crypto: `hashPin_(pin)` = salted SHA-256; `signToken_(payload)` / `verifyToken_(token)` = HMAC; `newSalt_()`.
- Session: `createSession_(email, role)` → token; `getSession_(token)` → {email, role} or null (expiry-checked).

## Phase 2  –  Auth & invite backend
- `signUp(name,email,pin)`  –  validate, hash PIN, create Mentee row, assign `MentorEmail=DEFAULT_MENTOR` (or invite's mentor), return token.
- `signIn(email,pin)`  –  verify hash, issue token.
- `requestMagicLink(email)`  –  create single-use token in `Invites`/session store, email link, 15m TTL.
- `redeemMagicLink(token)`  –  single-use consume, issue session.
- `inviteMentee(mentorToken,name,email)`  –  mentor-scoped; write invite (7d, single-use), email join link.
- `redeemInvite(token)` → returns prefilled name/email + mentorEmail for signup.
- Email templates: `emailLogin_`, `emailInvite_`, `emailReminder_`, `emailMentorActivity_`  –  branded HTML (amber/green, table-based, responsive) + plain-text fallback, no secrets.

## Phase 3  –  Mentee responses & streaks
- `getMyRecord(token)`  –  mentee's 40-day grid + responses + streak stats.
- `saveResponse(token, day, answers, otherReflections, remarks)`  –  validate day 1..40; set `SubmittedAt` (first) + `UpdatedAt` (edit); recompute streaks.
- Streak logic: calendar-day based; `computeStreaks_` returns {current, best, daysDone}; expose `isStreakBroken_`.
- `restartJourney(token)`  –  reset start date / progress after broken streak.
- `shareBlackPage(token, text)`  –  write "step for tomorrow" to `BlackPage` scoped by author.
- `getBlackPage(token)`  –  shared feed.

## Phase 4  –  Mentor backend
- `getMentorDashboard(mentorToken)`  –  assigned mentees list + progress summary.
- `getMenteeDetail(mentorToken, menteeId)`  –  full record + comments.
- `addComment(mentorToken, menteeId, day, text)`  –  write `MentorComments`.
- `reassignMentee(mentorToken, menteeId, newMentorEmail)`  –  update `MentorEmail`; notify.
- Mentor activity notification to assigned mentor on mentee submit (`emailMentorActivity_`).

## Phase 5  –  Frontend shell & tokens
- `index.html`: token system, layout primitives, router (hash-based), `api()` wrapper that uses `google.script.run` when present else `localStorage` mock.
- Reusable primitives: Button (primary/secondary/ghost/danger + sizes/states), Input+label+error, Card, Modal (focus trap), Toast (`aria-live`), Pill/Badge, Tabs, ProgressRing, Skeleton.
- Accessibility base: semantic HTML, focus-visible rings, `prefers-reduced-motion`, keyboard nav.

## Phase 6  –  Auth view
- Mentee/Mentor tabs; sign-in, sign-up (name/email/PIN w/ inline validation, preserve input on error), magic-link request + redeem, invite redeem prefilled signup.
- One clear primary action per state; loading + error + empty states.

## Phase 7  –  Mentee tracker view
- 40-day grid (done=green, current=amber), day editor (3 questions + Other reflections + Remarks), save → toast.
- Sidebar: current streak, best streak, days done + progress ring.
- Streak-broken modal + Restart journey.
- Black Page panel: share step + feed.

## Phase 8  –  Mentor dashboard view
- Mentee list + detail (full record, per-day comments, reassign, invite).
- Comment composer per day; invite modal; reassign modal.

## Phase 9  –  Email polish
- Verify all 4 templates: branded, responsive, table-based, plain-text fallback, one-click login, streak tiles, no secrets.

## Phase 10  –  Verification & docs
- `node --check` on extracted JS (or syntax sanity) for `index.html` script + `code.gs`.
- Standalone preview: open `index.html` without server; confirm localStorage fallback path works.
- Write `README.md` (setup, `setup()` one-time run, deploy steps, usage) and `architecture.md` (Mermaid flowchart of auth → daily flow → mentor review).
- Self-critique checklist pass (primary action, 8pt grid, no hardcoded colors, all states, keyboard/SR, AA contrast, 3 widths, empty/loading/error).

## Testing strategy
- Manual standalone run for each view at 360/768/1280px.
- Backend method smoke list documented in README (run `setup()`, then each public method once from GAS editor).
- Streak edge cases: miss a day → broken modal; edit same day → UpdatedAt changes, SubmittedAt stable.

## Risks / mitigations
- GAS `google.script.run` cannot return complex types reliably → return plain JSON-serializable objects only.
- Email deliverability/formatting → table-based HTML + text fallback.
- No server in standalone → mock must mirror backend contract exactly to avoid drift.
- HMAC pepper in Script Properties → documented as set-once during setup.
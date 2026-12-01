# 40 Days Purpose Driven Life Tracker — App Workflow

Google Apps Script web app: `code.gs` serves `index.html` once per page load; after that everything runs client-side via `google.script.run`, backed by Google Sheets.

## Overall architecture

```mermaid
flowchart TD
    A[code.gs doGet] --> B[HtmlService renders index.html<br>sandboxed iframe]
    B --> C[index.html loads<br>single page, JS toggles views]
    C --> D{URL has ?invite= or ?login=?}
    D -- yes --> E[claimInvite / claimLogin<br>signup with PIN or sign in]
    D -- no --> F[tryResume<br>token from localStorage only]
    E --> G[Session token issued<br>6h TTL, server-side revocable]
    F --> G
    G --> H[persistSession<br>localStorage only, no URL hash]
    H --> I{role?}
    I -- mentee --> J[Mentee Tracker]
    I -- mentor --> K[Mentor Dashboard]
    J & K --> L[google.script.run via callServer]
    L --> M[code.gs]
    M --> N[(Google Sheets:<br>Mentees, Mentors, Responses,<br>ResponsesArchive, BlackPage,<br>MentorComments, Invites,<br>BackdateApprovals, Messages)]
    M -.-> P[(Script Properties:<br>REVOKED_TOKENS, PINFAIL_*,<br>PINLOCK_*, APP_VERSION)]
```

## Auth and session lifecycle (implemented)

```mermaid
flowchart TD
    L[Sign in: email + PIN<br>+ optional Keep me signed in] --> LK0{PINLOCK_<role>_<email><br>lock still active?}
    LK0 -- yes --> DENY[Rejected: try again after 15 min<br>owner emailed at lockout<br>or self-recover via Forgot PIN]
    LK0 -- no --> V{PIN check}
    V -- fail --> FC[PINFAIL_<role>_<email> + 1]
    FC --> LC{Failures >= 5?}
    LC -- yes --> LK[PINLOCK_<role>_<email> = now + 15 min<br>owner notified by email]
    LC -- no --> A2[Allow retry]
    LK --> LK0
    V -- pass --> R[Clear PINFAIL_<br>clear PINLOCK_]
    R --> T[Issue session token<br>6h TTL, or 30 days with Keep me signed in]
    T --> LS[persistSession:<br>token in localStorage pdp.auth ONLY<br>no URL hash]
    LS --> U[Use app normally]

    U --> C[Every server call via callServer]
    C --> B{Token in REVOKED_TOKENS?<br>Script Properties revocation list<br>expired entries pruned on every check}
    B -- yes --> EX[Rejected: auto sign-out<br>draft stays in localStorage]
    B -- no --> E{Token expired?}
    E -- yes --> EX
    E -- no --> OK[Proceed]

    SO[Sign out] --> BL[revokeToken_:<br>SHA-256 of token into REVOKED_TOKENS<br>expired entries pruned]
    BL --> CLR[clearSession:<br>remove pdp.auth]
    CLR --> AUTH[Back to auth screen]

    FP[Forgot PIN: email entered] --> RPR[requestPinReset<br>6-digit temporary PIN emailed<br>valid 15 min, stored as pending hash<br>clears any lockout so it is usable]
    RPR --> SI2[Sign in with temporary PIN]
    SI2 --> PROM[Pending hash promoted:<br>temp PIN becomes the account PIN<br>pending entry deleted]
    PROM --> T
```

## Draft autosave and recovery (implemented)

```mermaid
flowchart TD
    TYP[Keystroke in any of the<br>4 reflection textareas] --> SD[saveDraft:<br>pdp.draft email -> day -> answers<br>keyed per account, skipped for read-only days]
    SD --> SAFE[Draft survives reload,<br>session expiry, and sign-out<br>never visible to another account]

    OPEN[Open a fillable day] --> CHK{Draft exists<br>for this account + day?}
    CHK -- yes --> RES[restoreDraft merges saved text<br>into server data<br>toast: Draft restored]
    CHK -- no --> FRESH[Empty form from server]
    RES & FRESH --> EDIT[Edit / save as normal]

    EDIT --> SV[saveDay succeeds] --> CLR[clearDraft:<br>entry removed from pdp.draft]
    SVX[saveDay fails or<br>session expired mid-save] --> KEEP[Draft kept<br>sign in again and it returns]

    RS[Restart journey] --> WIPE[clearAllDrafts:<br>every draft entry for the account removed<br>new attempt starts with clean forms]
```

## Mentee daily cycle

Counting from the set start date. Each day is fillable exactly once — after submission it is locked server-side and rendered as a collapsed, view-only summary.

```mermaid
flowchart TD
    S[Open tracker] --> P[firstOpenDayFromState<br>first day 0..currentDay not completed]
    S -. streak broken modal .-> RS[Restart journey<br>archive attempt to ResponsesArchive<br>tagged AttemptNo + ArchivedAt<br>reset StartDate, start clean] -.-> S
    P --> Q{Day already has<br>a submitted response?}
    Q -- yes --> R[LOCKED: collapsed view-only summary<br>green check + View only badge<br>click to expand answers and mentor comments<br>no textareas, no save, no share]
    Q -- no --> DR{Draft in pdp.draft<br>for this day?}
    DR -- yes --> DRR[Pre-fill form from draft<br>toast: Draft restored]
    DR -- no --> E[Editable form]
    DRR --> E
    E --> TYP[Every keystroke -> saveDraft<br>pdp.draft keyed by day]
    E --> C{Which day?}
    C -- "day == currentDay (today)" --> F[Save freely]
    C -- "day < currentDay (backdate)" --> G{Mentor approval<br>Used = 'no'?}
    G -- yes --> H[Consume approval, save]
    G -- no --> X[Blocked: needs mentor approval]
    F & H --> V[saveMenteeDay on server]
    V --> Y{Day already has response?}
    Y -- yes --> Z[Rejected: day is locked]
    Y -- no --> W[Response saved<br>approval marked Used = 'yes'<br>clearDraft for that day]
    W --> U[getProgress re-fetched<br>ring, daynav, stats updated]
    U --> N2{Next incomplete day<br>within currentDay?}
    N2 -- yes --> A2[Auto-advance: load next day]
    N2 -- no --> B2[Stay: next day unlocks tomorrow]
```

## Mentor flow

```mermaid
flowchart TD
    A[Mentor signs in<br>email + PIN<br>lockout after 5 failures] --> B[listMentees<br>cards with days done and streaks]
    B --> M2[Messages view:<br>getMentorActivity<br>ONE pass over Responses<br>per-mentee submission summaries]
    B --> C[openMentee<br>getMenteeRecord]
    C --> D[Review each day's reflection]
    C --> E[Add per-day comment<br>mentee sees it in tracker]
    C --> F[Save remarks for a day]
    C --> G[Approve backdate<br>Used = 'no']
    G --> H[Mentee approvedBackdates gains that day<br>mentee can fill it once]
    C --> I[Set start date<br>shifts the mentee's currentDay]
    C --> J[Reassign mentor / invite mentee<br>email link, 7-day expiry]
    E -. notifyMentee .-> MS[(Messages tab)]
```

## Messaging flow (implemented)

```mermaid
flowchart LR
    subgraph Mentor side
        MA[Comment / remark / submission] --> MB[notifyMentee writes<br>row to Messages tab<br>ToEmail = mentee email]
    end
    subgraph Mentee side
        MB --> MC[Mentee opens Messages view]
        MC --> MD[getMessages token<br>filters Messages by ToEmail<br>marks Read = yes]
        MC --> ME[getDay per completed day<br>mentor comments]
        MD & ME --> MF[Sorted list:<br>mentor messages + comments<br>+ progress notices]
    end
```

```mermaid
flowchart LR
    subgraph Mentor messages view
        MA2[loadMentorMessages] --> MB2[listMentees<br>per-mentee status cards]
        MA2 --> MC2[getMentorActivity<br>single read of Responses<br>replaces N+1 getMenteeRecord]
        MB2 & MC2 --> MD2[Merged, date-sorted feed<br>status + submissions]
    end
```

## Key behaviors

- **Session**: token lives in `localStorage` only (`pdp.auth`) — never in the URL hash, so it can't leak via history or copied links. Sessions last 6 hours, or 30 days when "Keep me signed in" is checked at sign-in; any "session expired" response auto-signs-out. Sign-out revokes the token server-side (revocation list in Script Properties), so a copied token is dead after logout.
- **Forgot PIN**: any user can request a temporary PIN by email (valid 15 min). Signing in with it sets it as the new PIN; the request also clears an active lockout, so a locked-out user is never permanently stuck.
- **Draft autosave**: while typing a reflection, every keystroke is saved to `localStorage` (`pdp.draft`, per day). If the session expires mid-typing, the draft survives re-auth and is restored into the form with a "Draft restored" toast; it is cleared only after a successful save.
- **No live updates**: mentor comments, approvals, and progress only refresh when the mentee reloads, navigates, or saves. There is no polling or push.
- **Email (push channel)**: one-time login links (15 min), invites (7 days), and daily reminders via the 8 AM script trigger.
- **Sequential days**: the tracker always opens the first incomplete day; gaps are filled in order from the start date.
- **Immutable submissions**: a submitted day can never be edited again — enforced in the UI (collapsed summary) and in `saveMenteeDay` on the server.
- **Restart = archive, never delete**: restarting the journey copies every response row to the `ResponsesArchive` tab (tagged `AttemptNo` and `ArchivedAt`), resets `StartDate` to now, and removes the rows from the active `Responses` tab so the new attempt starts clean. The mentee's history is never destroyed; each restart archives one more attempt (attempt 1, 2, 3…).

## Recommendations — implemented

The recommendations were designed here first (diagrams preserved in git history), then built as specified. The as-built diagrams now live in the sections above: **Auth and session lifecycle**, **Draft autosave and recovery**, and **Messaging flow**. Local preview fallbacks mirror every server behavior.

### What changed for each actor

| Actor | Before | After (implemented) |
|-------|--------|---------------------|
| Mentee | Token in URL hash; draft lost on session expiry; Messages view incomplete | Token only in localStorage; draft autosaved and restored after re-auth; full messages incl. mentor notes |
| Mentor | Messages view slow (N+1 reads); no way to know who read what | One bulk read via getMentorActivity; Messages tab marked read on delivery |
| Security | Sign-out is cosmetic; unlimited PIN guesses | Server-side revocation on sign-out; 15-min lockout after 5 PIN failures |
| Developer | Hardcoded build tag; preview diverges from prod | Version from Script Properties (`APP_VERSION`); preview parity incl. setStartDate |

## Gaps and recommendations (audit)

Findings from the app review. Status reflects implementation as of this update.

| # | Gap | Where | Recommendation | Status |
|---|-----|-------|----------------|--------|
| 1 | Sign out doesn't revoke the session — `signOut()` is a no-op (`return { ok: true }`); tokens are stateless HMAC with no blacklist | `code.gs` | Maintain a server-side token blacklist (or an `iat`-based revocation list per user in Script Properties) that `requireSession_` checks, so sign-out truly invalidates the token | **Fixed** |
| 2 | Session token persisted in the URL hash (`#t=...`) | `persistSession()` | Keep the token in `localStorage` only (or an HttpOnly cookie equivalent), so it can't leak via browser history, screenshots, or copied links | **Fixed** |
| 3 | Draft loss on session expiry — expiry auto-signs-out and hides the view; typed-but-unsaved reflections vanish | `callServer()`, `save()` | Autosave drafts to `localStorage` per day, and on session-expired show a re-auth prompt that preserves the form instead of discarding it | **Fixed** |
| 4 | "Restart journey" silently deleted ALL responses, one click, no confirmation | `restartJourney_` | Never delete mentee history — archive the attempt instead (see Restart = archive, never delete above) | **Fixed** |
| 5 | Day-boundary mismatch — server computes `currentDay` in the script timezone, client in the browser timezone; date-only strings parse as UTC | `currentDayFromStart_` vs `currentDayFromStartLocal` | Compute the day number in one place: have the server return `currentDay` and `serverToday`, and have the client display-only trust it (it already does for saves); normalize `StartDate` to local midnight in the script timezone | **Fixed** |
| 6 | No PIN rate limiting — 4–6 digit PIN, unlimited attempts, fast SHA-256 | `verifyPin_` / `loginWithPin` | Add failed-attempt tracking per email in the Mentees/Mentors rows (e.g., `FailCount`, `LockedUntil`), lock for 15 min after 5 failures, and reset on success | **Fixed** |
| 7 | Preview/prod divergence — `api.setStartDate` has no local fallback (TypeError in preview); local `restartJourney` diverged from server (now aligned); day-0 approval filter differs (`d>=1` client-local vs `d>=0` server) | `index.html` api object | Add a local `setStartDate` fallback and align the day-0 filter to `d>=0` in the client-local progress code | **Fixed** |
| 8 | Build tag is hardcoded `'v2'` in `buildInfo()` | `code.gs` | Store the version in Script Properties at deploy time and return it, so the on-screen build tag reflects the actual deployment | **Fixed** (set `APP_VERSION` Script Property at deploy) |
| 9 | N+1 sheet reads — mentor Messages view calls `getMenteeRecord` per mentee, each scanning the whole Responses sheet | `loadMentorMessages()` | Add a bulk `getMentorActivity` server function that reads Responses once and returns per-mentee summaries | **Fixed** |
| 10 | Messages sheet is write-only — `notifyMentee` writes to the Messages tab, but the mentee Messages view only renders mentor comments and submissions | `index.html` vs `code.gs` | Add a `getMessages(token)` server function and render the Messages tab in the mentee Messages view (with a read/unread flag) | **Fixed** (messages rendered; per-item read/unread badge not yet shown in UI) |
| 11 | Mentee re-save could overwrite Q1–Q3 after mentor review | `saveMenteeDay` | Locked: a day with an existing response can never be saved again | **Fixed** |

### Second-pass audit (gaps introduced or exposed by the fixes above)

| # | Gap | Where | Recommendation | Status |
|---|-----|-------|----------------|--------|
| 12 | Drafts were keyed only by day, so two mentee accounts on one browser could see each other's unsaved text | `pdp.draft` | Key the draft map by account email, then day | **Fixed** |
| 13 | Restarting the journey kept the old attempt's draft, which would pre-fill day 0 of the new attempt | `restartBtn` handler | Wipe all of the account's draft entries on restart | **Fixed** |
| 14 | PIN lockout is per email, so anyone who knows an email can force a 15-min lockout (denial of service) | `recordPinFailure_` | Lockout now emails the account owner immediately (via `emailPinLocked_`), so abuse is visible to the victim; the email points to **Forgot PIN**, which lifts the lockout and sets a fresh PIN. Residual risk (repeated lockout attempts, rate-limited to one email per 5 wrong tries and per lockout window) accepted | **Fixed** |
| 15 | `REVOKED_TOKENS` Script Property could grow without bound (9KB value cap) | `isTokenRevoked_` | Prune expired entries on every revocation check and write back only when something was pruned | **Fixed** |
| 16 | Date-only `startDate` (`YYYY-MM-DD`) parsed as UTC midnight, shifting the day count by one in timezones behind UTC — client preview and server streak/day math | `currentDayFromStart_`, `computeStreaks_`, `isStreakBroken_`, `setStartDate_`, `signUp`, `currentDayFromStartLocal` | Shared parsers that treat `YYYY-MM-DD` as script-timezone midnight (`parseStartDate_` on the server, `parseDateOnlyLocal` in the preview), applied at every parse site | **Fixed** |

### PIN reset and remember me (added after the second-pass audit)

- **Forgot PIN (all users)**: entering an email and tapping **Forgot PIN** emails a 6-digit temporary PIN, valid 15 minutes, and clears any active lockout. Signing in with the temporary PIN promotes it to the account's real PIN. The reply is identical whether or not the account exists, so the endpoint cannot be used to probe emails.
- **Keep me signed in**: the sign-in forms default to a checked "Keep me signed in for 30 days" box. Checked, the session token is issued with a 30-day TTL instead of 6 hours. Sign-out revocation applies to both.

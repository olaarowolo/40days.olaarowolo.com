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
    M --> N[(Google Sheets:<br>Mentees, Mentors, Responses,<br>BlackPage, MentorComments,<br>Invites, BackdateApprovals,<br>Messages)]
```

## Mentee daily cycle

Counting from the set start date. Each day is fillable exactly once — after submission it is locked server-side and rendered as a collapsed, view-only summary.

```mermaid
flowchart TD
    S[Open tracker] --> P[firstOpenDayFromState<br>first day 0..currentDay not completed]
    S -. streak broken modal .-> RS[Restart journey<br>archive attempt to ResponsesArchive<br>reset StartDate, start clean] -.-> S
    P --> Q{Day already has<br>a submitted response?}
    Q -- yes --> R[LOCKED: collapsed view-only summary<br>green check + View only badge<br>click to expand answers and mentor comments<br>no textareas, no save, no share]
    Q -- no --> E[Editable form]
    E --> C{Which day?}
    C -- "day == currentDay (today)" --> F[Save freely]
    C -- "day < currentDay (backdate)" --> G{Mentor approval<br>Used = 'no'?}
    G -- yes --> H[Consume approval, save]
    G -- no --> X[Blocked: needs mentor approval]
    F & H --> V[saveMenteeDay on server]
    V --> Y{Day already has response?}
    Y -- yes --> Z[Rejected: day is locked]
    Y -- no --> W[Response saved<br>approval marked Used = 'yes']
    W --> U[getProgress re-fetched<br>ring, daynav, stats updated]
    U --> N2{Next incomplete day<br>within currentDay?}
    N2 -- yes --> A2[Auto-advance: load next day]
    N2 -- no --> B2[Stay: next day unlocks tomorrow]
```

## Mentor flow

```mermaid
flowchart TD
    A[Mentor signs in<br>email + PIN] --> B[listMentees<br>cards with days done and streaks]
    B --> C[openMentee<br>getMenteeRecord]
    C --> D[Review each day's reflection]
    C --> E[Add per-day comment<br>mentee sees it in tracker]
    C --> F[Save remarks for a day]
    C --> G[Approve backdate<br>Used = 'no']
    G --> H[Mentee approvedBackdates gains that day<br>mentee can fill it once]
    C --> I[Set start date<br>shifts the mentee's currentDay]
    C --> J[Reassign mentor / invite mentee<br>email link, 7-day expiry]
```

## Key behaviors

- **Session**: token lives in `localStorage` only (`pdp.auth`) — never in the URL hash, so it can't leak via history or copied links. Sessions expire after 6 hours; any "session expired" response auto-signs-out. Sign-out revokes the token server-side (revocation list in Script Properties), so a copied token is dead after logout.
- **Draft autosave**: while typing a reflection, every keystroke is saved to `localStorage` (`pdp.draft`, per day). If the session expires mid-typing, the draft survives re-auth and is restored into the form with a "Draft restored" toast; it is cleared only after a successful save.
- **No live updates**: mentor comments, approvals, and progress only refresh when the mentee reloads, navigates, or saves. There is no polling or push.
- **Email (push channel)**: one-time login links (15 min), invites (7 days), and daily reminders via the 8 AM script trigger.
- **Sequential days**: the tracker always opens the first incomplete day; gaps are filled in order from the start date.
- **Immutable submissions**: a submitted day can never be edited again — enforced in the UI (collapsed summary) and in `saveMenteeDay` on the server.
- **Restart = archive, never delete**: restarting the journey copies every response row to the `ResponsesArchive` tab (tagged `AttemptNo` and `ArchivedAt`), resets `StartDate` to now, and removes the rows from the active `Responses` tab so the new attempt starts clean. The mentee's history is never destroyed; each restart archives one more attempt (attempt 1, 2, 3…).

## Recommendations — implemented flow

The design below was drawn **before** implementation, then built as specified. Both the auth/session lifecycle and the data/messaging flow are now live in `code.gs` and `index.html` (local preview fallbacks included).

### Proposed: auth & session lifecycle (gaps 1, 2, 3, 6)

```mermaid
flowchart TD
    L[Sign in: email + PIN] --> V{PIN check}
    V -- fail --> FC[FailCount + 1]
    FC --> LC{FailCount >= 5?}
    LC -- yes --> LK[LockedUntil = now + 15 min<br>reject all attempts meanwhile]
    LC -- no --> A2[Allow retry]
    LK --> V
    V -- pass --> R[FailCount = 0]
    R --> T[Issue session token]
    T --> LS[Store token in localStorage ONLY<br>no URL hash, no history leak]
    LS --> U[Use app normally]

    U --> C[Every server call]
    C --> B{Token on blacklist?<br>Script Properties revocation list}
    B -- yes --> EX[Rejected: sign in again]
    B -- no --> E{Token expired?}
    E -- yes --> EX
    E -- no --> OK[Proceed]

    SO[Sign out] --> BL[Add token to blacklist<br>server-side revocation]
    BL --> CLR[Clear localStorage]
    CLR --> AUTH[Back to auth screen]

    SAVE[Save reflection] --> D{Session still valid?}
    D -- yes --> SV[Save to server]
    D -- no/expires --> DA[Draft already in localStorage<br>pdp.draft.day-N]
    DA --> RE[Re-auth prompt keeps form]
    RE --> RI[Sign in again] --> RES[Restore draft into form<br>retry save]
```

### Proposed: data & messaging flow (gaps 5, 7, 8, 9, 10)

```mermaid
flowchart TD
    subgraph Server [code.gs - single source of truth]
        TZ[currentDay computed ONCE<br>in script timezone, normalized<br>StartDate to local midnight]
        V2[buildInfo reads version<br>from Script Properties]
        BULK[getMentorActivity<br>one pass over Responses<br>returns per-mentee summaries]
        MSG[getMessages token<br>reads Messages tab<br>with Read flag]
    end

    subgraph Client [index.html]
        DISP[Client only DISPLAYS server currentDay<br>never recomputes it]
        FALL[Local preview fallbacks for<br>setStartDate, day-0 approvals]
        MVIEW[Mentee Messages view renders<br>Messages tab + comments]
    end

    TZ --> DISP
    V2 --> TAG[build tag reflects real deployment]
    BULK --> FAST[Mentor Messages: 1 read, not N+1]
    MSG --> MVIEW
    FALL --> SAME[Preview behaves like production]
```

### What changes for each actor

| Actor | Before (current) | After (proposed) |
|-------|------------------|------------------|
| Mentee | Token in URL hash; draft lost on session expiry; Messages view incomplete | Token only in localStorage; draft autosaved and restored after re-auth; full messages incl. mentor notes |
| Mentor | Messages view slow (N+1 reads); no way to know who read what | One bulk read; messages show read/unread |
| Security | Sign-out is cosmetic; unlimited PIN guesses | Server-side revocation; 15-min lockout after 5 failures |
| Developer | Hardcoded build tag; preview diverges from prod | Version from Script Properties; preview parity |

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

# Prompt: Build "40 Days Purpose Driven Life Tracker"

You are a senior full-stack engineer + UI/UX designer. Build a complete, deployable web app per the spec below. Work autonomously: plan, implement, test, and verify. Do not ask for clarification unless truly blocked; make sensible decisions and state assumptions.

## Product
A private, PIN-protected web app that guides **multiple mentees** through a 40-day devotional journey on *The Purpose Driven Life*. Each day a mentee answers 3 reflection questions + "Other reflections" + "Remarks", tracks progress/streaks, and can share their "step for tomorrow" to a shared **Black Page**. A **mentor** reviews each assigned mentee's full record and adds per-day comments.

## Tech stack (fixed)
- **Frontend:** single-file `index.html` (vanilla JS, no build step). Must run both inside Google Apps Script (`google.script.run`) and standalone (fall back to `localStorage`).
- **Backend:** Google Apps Script `code.gs` (V8), `appsscript.json` manifest, deployed as an anonymous web app.
- **Storage:** Google Sheets. First run (`setup()`) creates tabs: `Mentees`, `Mentors`, `Responses`, `BlackPage`, `MentorComments`, `Invites`. Cache spreadsheet ID in Script Properties.

## Auth (passwordless + PIN)
- Sign up: name + email + 4–6 digit PIN (salted SHA-256 hash, never plaintext).
- Sign in: email + PIN → short-lived signed session token (~6h, HMAC).
- Magic-link fallback: one-time email login link (15-min TTL, single use).
- Invite flow: a mentor invites a mentee (name+email) → app emails a single-use join link (7-day expiry) → opens signup pre-filled → mentee sets PIN → record auto-assigned to the **inviting mentor**. Direct sign-up stays open to anyone with the URL (defaults to a `DEFAULT_MENTOR`).

## Mentor assignment
- Each mentee has `MentorEmail`. Mentors see only their assigned mentees. Mentors can reassign. Activity notifications go to the assigned mentor.

## Daily flow & streaks
- 40-day grid (done=green, current=amber). Save writes `SubmittedAt` (first) + `UpdatedAt` (edit).
- Sidebar: current streak, best streak, days done + progress ring.
- Calendar-day streak: if a mentee misses a full day, block with a "streak broken" modal + **Restart journey**.

## Email (branded HTML, amber/green, responsive, table-based, plain-text fallback)
- Login link, invite link, daily reminder (streak tiles + one-click login), mentor activity notification.

## UX/UI requirements
- Clean, calm, spiritual aesthetic; responsive mobile-first; accessible (labels, focus states, ARIA, keyboard nav).
- Three views: Auth (Mentee/Mentor tabs), Mentee tracker, Mentor dashboard (list + detail with per-day comments + reassign + invite).
- Use a consistent design token system (colors, spacing, typography, radius). No emojis in UI.

## Ebook download
- Add a header button "Download the book (ebook)" linking to the shared ebook:
  ```html
  <a class="btn btn-primary btn-sm" id="ebookBtn" href="https://drive.google.com/uc?export=download&amp;id=1-pre0GELPsrp_YdGkNXZumKLqjW5RycS" target="_blank" rel="noopener noreferrer">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>
    Download the book (ebook)
  </a>
  ```

## Deliverables
1. `code.gs`, `index.html`, `appsscript.json`.
2. `README.md` with setup, deploy, and usage steps.
3. `architecture.md` with a Mermaid flow diagram.
4. Verify: JS syntax valid; standalone preview works without a server; document the one-time `setup()` requirement for new tabs.

## Constraints
- No secrets/keys in code or email. Hash all PINs. Validate/sanitize all inputs. Scope every data call by session role. Keep it dependency-free.

## Guide: Improve UI/UX Skill (apply while building)

Treat UI quality as a first-class requirement. Use this loop for every screen: **wireframe → tokens → implement → critique → refine.**

### 1. Design tokens first
- Define CSS variables once: color (semantic: bg/surface/text/muted/border/accent/danger/success), spacing scale (4/8/12/16/24/32/48), radius, shadow, typography scale, breakpoints.
- Never hardcode raw hex/px in components; reference tokens so the whole app stays consistent and themeable.

### 2. Layout & spacing
- Use an 8-point spacing grid. Group related elements with proximity; separate with whitespace, not borders.
- Establish clear visual hierarchy: one primary focal point per screen (size, weight, color).
- Mobile-first; test at 360px, 768px, 1280px. Use flex/grid, avoid fixed widths.

### 3. Typography
- Max 2 families (1 serif display + 1 sans body). Limit to 3–4 sizes per screen.
- Body line-height 1.5–1.6; headings tighter. Keep line length 45–75ch.

### 4. Color & contrast
- Meet WCAG AA: 4.5:1 body text, 3:1 large text/UI. Never rely on color alone (pair with icon/text).
- Use one accent color for primary actions; reserve destructive/success for their meanings.

### 5. Components & states
- Every interactive element needs default/hover/focus-visible/active/disabled/loading states.
- Reusable primitives: Button (primary/secondary/ghost/danger, sizes), Input+label+error, Card, Modal, Toast, Pill/Badge, Tabs.
- Forms: visible labels, inline validation, helpful error text, preserve input on error.

### 6. Accessibility
- Semantic HTML, ARIA where needed, keyboard operable, visible focus rings, `aria-live` for toasts, focus trap in modals, respect `prefers-reduced-motion`.

### 7. Motion & feedback
- Subtle 150–250ms transitions; animate only transform/opacity. Optimistic UI + loading skeletons. Confirm every action with a toast.

### 8. Self-critique checklist (run before declaring done)
- Does each screen have one clear primary action? Is spacing on the 8pt grid? Any hardcoded colors? All states defined? Keyboard + screen-reader pass? Contrast AA? Responsive at 3 widths? Empty/loading/error states designed?

### 9. Study references (for deeper skill growth)
- Nielsen Norman Group (nngroup.com)  –  usability heuristics.
- Refactoring UI (Wathan & Schoger)  –  practical visual design rules.
- Material Design 3 & Apple HIG  –  component/state patterns.
- web.dev/learn/design & MDN accessibility  –  contrast, focus, ARIA.
- A11Y Project checklist  –  WCAG quick wins.

### 10. Practice loop
- After each screen, screenshot it, critique against the checklist, list 3 concrete fixes, apply them. Iterate until no checklist item fails.
  <!-- ============ MENTOR VIEW ============ -->
  <div id="mentorView" hidden>
    <header class="topbar">
      <div class="brand">
        <div><h1>Mentor Dashboard</h1><p>Review and comment on mentee records</p></div>
      </div>
      <div class="topbar-right">
        <span class="whoami">Mentor</span>
      </div>
    </header>

    <div id="mentorList">
      <div class="mentor-head">
        <h2 style="font-size:1.2rem">Mentees</h2>
        <div style="display:flex;gap:var(--space-sm)">
          <button type="button" class="btn btn-secondary btn-sm" id="inviteToggle">Invite mentee</button>
          <button type="button" class="btn btn-ghost btn-sm" id="exportMenteesCsv">Export CSV</button>
          <button type="button" class="btn btn-ghost btn-sm" id="refreshMentees">Refresh</button>
        </div>
      </div>
      <form id="inviteForm" autocomplete="off" hidden style="display:flex;flex-wrap:wrap;gap:var(--space-sm);align-items:flex-end;margin-bottom:var(--space-lg);padding:var(--space-md);background:var(--color-muted);border-radius:var(--radius-md)">
        <div class="field" style="flex:1;min-width:140px;margin:0"><label for="invName">Mentee name</label><input type="text" id="invName" maxlength="40" placeholder="Firstname"></div>
        <div class="field" style="flex:1;min-width:160px;margin:0"><label for="invEmail">Mentee email</label><input type="email" id="invEmail" placeholder="mentee@example.com"></div>
        <div class="field" style="flex:1;min-width:140px;margin:0"><label for="invStart">Start date</label><input type="date" id="invStart"></div>
        <button type="submit" class="btn btn-primary btn-sm">Send invite</button>
        <p class="form-err" id="inviteErr" style="flex-basis:100%;margin:0"></p>
      </form>
      <div class="mentee-grid" id="menteeGrid"></div>
    </div>

    <div id="mentorDetail" hidden>
      <a class="backlink" id="backToList">&larr; Back to all mentees</a>
      <div class="card" style="margin-bottom:var(--space-lg)">
        <h2 id="mdName"></h2>
        <p class="sub" id="mdMeta" style="color:var(--color-muted-foreground);font-size:.85rem"></p>
        <div class="stats" id="mdStats"></div>
        <div class="actions" style="margin-top:var(--space-sm)">
          <button type="button" class="btn btn-ghost btn-sm" id="exportMenteeRecordBtn">Export this record (CSV)</button>
          <button type="button" class="btn btn-ghost btn-sm" id="exportMenteeArchiveBtn">Export archive records (CSV)</button>
          <button type="button" class="btn btn-ghost btn-sm" id="resendCertificateBtn" hidden>Resend certificate emails</button>
        </div>
        <div class="field md-start-field" style="margin-top:var(--space-sm);display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <label for="setStartDate" style="margin:0;font-size:.85rem">Set start date (day 0) <span style="color:var(--color-muted-foreground);font-size:.75rem">(dd/mm/yyyy)</span></label>
          <input type="date" id="setStartDate" placeholder="dd/mm/yyyy">
          <button type="button" class="btn btn-secondary btn-sm" id="setStartDateBtn">Set start date</button>
          <p class="sub" id="setStartDateErr" style="color:var(--color-destructive);margin:4px 0 0 0;font-size:.8rem"></p>
        </div>
        <div class="md-calendar">
          <h3>Activity calendar</h3>
          <p id="mdDateNote" class="date-note"></p>
          <div id="mdGrid" class="grid" role="img" aria-label="40-day word count grid"></div>
          <div class="grid-legend">
            <span>0</span>
            <i class="swatch lvl-0"></i>
            <i class="swatch lvl-1"></i>
            <i class="swatch lvl-2"></i>
            <i class="swatch lvl-3"></i>
            <i class="swatch lvl-4"></i>
            <i class="swatch lvl-5"></i>
            <span>200+</span>
          </div>
        </div>
        <div class="reassign">
          <label for="reassignEmail">Assigned mentor</label>
          <div class="reassign-row">
            <input type="email" id="reassignEmail" list="mentorOptions" placeholder="mentor@example.com">
            <datalist id="mentorOptions"></datalist>
            <button type="button" class="btn btn-secondary btn-sm" id="reassignBtn">Reassign</button>
          </div>
        </div>
      </div>
      <div id="mdApprovals"></div>
      <div id="mdRecords"></div>
      <div id="mdPastAttempts"></div>
    </div>
  </div>

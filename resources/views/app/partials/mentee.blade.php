  <!-- ============ MENTEE VIEW ============ -->
  <div id="menteeView" hidden>
    <header class="topbar">
      <div class="topbar-right">
        <span class="pill good" id="mentorChip" hidden>Mentor</span>
        <span class="whoami" id="whoami"></span>
        <div class="progress-ring" role="img" aria-label="Journey progress">
          <svg width="84" height="84" viewBox="0 0 84 84">
            <circle cx="42" cy="42" r="36" fill="none" stroke="#EFE7D6" stroke-width="8"/>
            <circle id="ringFill" cx="42" cy="42" r="36" fill="none" stroke="url(#g)" stroke-width="8" stroke-linecap="round" stroke-dasharray="226.2" stroke-dashoffset="226.2"/>
            <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F59E0B"/><stop offset="1" stop-color="#D97706"/></linearGradient></defs>
          </svg>
          <div class="num"><span id="ringText">0/40<small>days</small></span></div>
        </div>
      </div>
    </header>

    <section class="hero">
      <div class="greeting" id="greeting">Dear Friend,</div>
      <p class="lede">It is another day on this 40-day journey. Ask yourself these questions. Reflecting on them allows the ideas you have read to sink in &ndash; assimilating how they speak to you.</p>
      <div class="hero-actions">
      <a class="btn btn-primary btn-sm" href="https://drive.google.com/uc?export=download&amp;id=1-pre0GELPsrp_YdGkNXZumKLqjW5RycS" target="_blank" rel="noopener noreferrer" data-auth-gate>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>
          Download the book (ebook)
        </a>
      </div>
      <div class="qgrid">
        <div class="qcard q1">
          <div class="ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0-6 6c0 2.2 1.2 3.6 2.4 4.8.7.7 1.1 1.3 1.3 2.2h4.6c.2-.9.6-1.5 1.3-2.2C17 12.6 18 11.2 18 9a6 6 0 0 0-6-6Z"/><path d="M9 18h6M10 21h4"/></svg></div>
          <div><h3>What is God saying to me through this?</h3><p>Listen for the word that meets you today.</p></div>
        </div>
        <div class="qcard q2">
          <div class="ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/></svg></div>
          <div><h3>How can I apply this truth today?</h3><p>Turn insight into a lived practice.</p></div>
        </div>
        <div class="qcard q3">
          <div class="ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></div>
          <div><h3>What step can I take tomorrow to align more with my purpose?</h3><p>One deliberate step forward.</p></div>
        </div>
      </div>
      <div class="note"><strong>Double-check the third question</strong> and share it on the black page below. Ensure you do these &ndash; they are what make the reading sink in.</div>
    </section>

    <div class="layout">
      <section class="card">
        <h2 id="formTitle">Day 1 &ndash; Your reflection</h2>
        <p class="lastsaved" id="lastSaved"><span class="dotp"></span><span id="lastSavedText">Not saved yet</span></p>
        <div id="daySummary" class="day-summary" hidden>
          <div class="ds-head" id="dsToggle" role="button" tabindex="0" aria-expanded="false" aria-controls="dsBody">
            <h3>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
              <span id="dsTitle">Day &ndash; completed</span>
            </h3>
            <span class="ds-badge">View only</span>
          </div>
          <div class="ds-body" id="dsBody" hidden></div>
        </div>
        <div id="awaitApprovalNote" class="note" hidden><strong>Awaiting mentor approval</strong> &ndash; your mentor will review this backdated submission. You will see it marked approved once they confirm it.</div>
        <form id="reflectionForm" autocomplete="off">
          <div class="field">
            <h2 class="q-title">What is God saying to me through this?</h2>
            <label class="sr-only" for="whatIsGodSaying">What is God saying to me through this?</label>
            <textarea id="whatIsGodSaying" placeholder="Draft your response here"></textarea>
          </div>
          <div class="field">
            <h2 class="q-title">How can I apply this truth today?</h2>
            <label class="sr-only" for="howToApply">How can I apply this truth today?</label>
            <textarea id="howToApply" placeholder="Draft your response here"></textarea>
          </div>
          <div class="field q3field">
            <h2 class="q-title">What step can I take tomorrow to align more with my purpose?</h2>
            <label class="sr-only" for="stepTomorrow">What step can I take tomorrow to align more with my purpose?</label>
            <textarea id="stepTomorrow" placeholder="Draft your response here"></textarea>
            <div class="share-row">
              <span class="tip">Double-check this answer, then share it below.</span>
              <button type="button" class="btn btn-secondary btn-sm" id="shareBtn">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/></svg>
                Share to Black Page
              </button>
            </div>
          </div>
          <div class="field">
            <h2 class="q-title">Other reflections</h2>
            <label class="sr-only" for="otherReflections">Other reflections</label>
            <textarea id="otherReflections" placeholder="Draft your response here"></textarea>
          </div>
          <div class="mentor-comments" id="mentorComments" hidden>
            <h3><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/></svg> Mentor notes for this day</h3>
            <div id="mentorCommentsList"></div>
          </div>

          <div class="actions">
            <button type="button" class="btn btn-ghost" id="prevDay" aria-label="Previous day">&larr; Prev</button>
            <button type="button" class="btn btn-ghost" id="nextDay" aria-label="Next day">Next &rarr;</button>
            <span class="spacer"></span>
            <button type="submit" class="btn btn-primary" id="saveBtn">Save reflection</button>
          </div>
        </form>
      </section>

      <aside class="card">
        <h2>Your journey</h2>
        <div class="stats">
          <div class="stat"><span class="n" id="statStreak">0</span><span class="l">Day streak</span></div>
          <div class="stat"><span class="n" id="statBest">0</span><span class="l">Best streak</span></div>
          <div class="stat"><span class="n" id="statDone">0</span><span class="l">Days done</span></div>
        </div>
        <div class="daynav" id="daynav" role="tablist" aria-label="Days"></div>
        <div class="legend">
          <span><i class="dot" style="background:var(--color-muted);border:1px solid var(--color-border)"></i> Upcoming</span>
          <span><i class="dot" style="background:rgba(5,150,105,.3)"></i> Completed</span>
          <span><i class="dot" style="background:var(--color-primary)"></i> Current</span>
        </div>
      </aside>
    </div>

    <section class="cta">
      <div class="cta-ic" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 6.9H22l-5.8 4.2 2.2 6.9L12 16.8 5.6 20l2.2-6.9L2 8.9h7.6L12 2Z"/></svg></div>
      <div class="cta-body">
        <h2>Keep going beyond 40 days</h2>
        <p>You have shown up for yourself. Consider signing up for <strong>Beyond Success</strong>, a 7-week leadership programme facilitated by Dr. Olasunkanmi Arowolo. Earn a certificate signed by John Maxwell and reserve your place in the next cohort &ndash; keep the momentum alive with a community walking the same path.</p>
        <a class="btn btn-primary" href="https://olaarowolo.com/beyond-success" target="_blank" rel="noopener noreferrer">Sign up for the next cohort
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </a>
      </div>
    </section>
  </div>

  <!-- ============ HOME VIEW ============ -->
  <div id="homeView" hidden>
    <header class="hero home-hero">
      <div class="home-greeting" id="homeGreeting">Welcome back</div>
      <p class="home-lede" id="homeLede">Your 40-day purpose-driven journey continues.</p>
      <div class="actions">
        <button type="button" class="btn btn-primary" data-nav="mentee" id="homeHeroPrimary">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          <span id="homeHeroPrimaryLabel">Open my tracker</span>
        </button>
        <button type="button" class="btn btn-secondary" data-nav="mentor" id="homeHeroSecondary">Mentor dashboard</button>
      </div>
    </header>
    <div class="stats" id="homeStats">
      <div class="stat"><span class="n" id="homeStatA">0</span><span class="l" id="homeStatALabel">Day streak</span></div>
      <div class="stat"><span class="n" id="homeStatB">0</span><span class="l" id="homeStatBLabel">Best streak</span></div>
      <div class="stat"><span class="n" id="homeStatC">0</span><span class="l" id="homeStatCLabel">Days done</span></div>
    </div>
    <section class="card" id="homeProgressCard" hidden>
      <h2>Your progress</h2>
      <div class="daynav" id="homeDaynav" role="tablist" aria-label="Days"></div>
      <div class="legend">
        <span><i class="dot" style="background:var(--color-muted);border:1px solid var(--color-border)"></i> Upcoming</span>
        <span><i class="dot" style="background:rgba(5,150,105,.3)"></i> Completed</span>
        <span><i class="dot" style="background:var(--color-primary)"></i> Current</span>
      </div>
    </section>
    <section class="card" id="homeMentorCard" hidden>
      <h2>Your mentor</h2>
      <div id="homeMentorInfo" class="sub"></div>
    </section>
    <section class="card" id="homeMenteesCard" hidden style="margin-top:var(--space-xl)">
      <h2>Your mentees</h2>
      <div id="homeMenteesInfo"></div>
    </section>
    <section class="card" style="margin-top:var(--space-xl)">
      <h2>Quick actions</h2>
      <div class="actions">
        <button type="button" class="btn btn-primary" data-nav="mentee" id="homeQuickContinue">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          <span id="homeQuickContinueLabel">Continue reflection</span>
        </button>
        <button type="button" class="btn btn-secondary" data-nav="messages">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/></svg>
          View messages
        </button>
        <a class="btn btn-ghost" href="https://drive.google.com/uc?export=download&amp;id=1-pre0GELPsrp_YdGkNXZumKLqjW5RycS" target="_blank" rel="noopener noreferrer" data-auth-gate>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>
          Download ebook
        </a>
      </div>
    </section>
  </div>

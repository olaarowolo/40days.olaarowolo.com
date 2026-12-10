  <footer class="app-footer">
    <div class="wrap footer-grid">
      <div class="footer-brand">
        <div class="mark" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8"/></svg>
        </div>
        <div>
          <div class="footer-title">40 Days Purpose Driven Life</div>
          <p class="tagline">A daily reflection tracker</p>
          <p class="footer-desc">Read, reflect, and share your step for tomorrow &ndash; one day at a time.</p>
        </div>
      </div>
      <nav class="footer-col" aria-label="Explore">
        <h4>Explore</h4>
        <a data-nav="home" href="#home">Home</a>
        <a href="{{ route('about') }}">About the journey</a>
        <a data-nav="mentee" href="#mentee">Tracker</a>
        <a data-nav="mentor" data-role="mentor" href="#mentor">Mentor</a>
        <a data-nav="messages" href="#messages">Messages</a>
        <a data-nav="blackpage" href="#blackpage">Black Page</a>
        <a data-nav="settings" href="#settings">Settings</a>
      </nav>
      <div class="footer-col">
        <h4>Resources</h4>
        @if($spa ?? false)
        <a href="https://drive.google.com/uc?export=download&amp;id=1-pre0GELPsrp_YdGkNXZumKLqjW5RycS" target="_blank" rel="noopener noreferrer" data-auth-gate>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>
          Ebook (PDF)
        </a>
        @endif
        <a class="auth-hide" data-nav="auth" href="#auth">Sign in</a>
      </div>
    </div>
    <div class="footer-base">&copy; 2026 40 Days Purpose Driven Life &middot; Built for the 40-day journey</div>
  </footer>

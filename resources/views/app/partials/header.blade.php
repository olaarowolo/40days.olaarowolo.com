<header class="app-header">
  <div class="header-inner">
    <div class="brand">
      <div class="mark" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8"/></svg>
      </div>
      <div>
        <h1 class="app-title">40 Days Purpose Driven Life</h1>
        <p class="tagline">A daily reflection tracker</p>
      </div>
    </div>
    <button type="button" class="nav-toggle" aria-label="Toggle menu" aria-expanded="false" aria-controls="headerActions">
      <span class="bars" aria-hidden="true"></span>
    </button>
    <div class="header-actions" id="headerActions">
      <div class="drawer-head">
        <span class="drawer-title">Menu</span>
        <button type="button" class="nav-close" id="navClose" aria-label="Close menu">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <a class="btn btn-ghost btn-sm auth-only" data-nav="home" href="#home" hidden>Home</a>
      <a class="btn btn-ghost btn-sm auth-only" data-nav="mentee" data-role="mentee" href="#mentee" hidden>Tracker</a>
      <a class="btn btn-ghost btn-sm auth-only" data-nav="mentor" data-role="mentor" href="#mentor" hidden>Mentor</a>
      <a class="btn btn-ghost btn-sm auth-only" data-nav="messages" href="#messages" hidden>Messages</a>
      <a class="btn btn-ghost btn-sm auth-only" data-nav="blackpage" href="#blackpage" hidden>Black Page</a>
      <a class="btn btn-ghost btn-sm auth-only" data-nav="settings" href="#settings" hidden>Settings</a>
      <a class="btn btn-ghost btn-sm auth-only" data-nav="email" href="#email" hidden>Email</a>
      <button type="button" class="btn btn-ghost btn-sm auth-only" id="headerSignOut" hidden>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>
        Sign out
      </button>
      @if($spa ?? false)
      <a class="btn btn-primary btn-sm" id="ebookBtn" href="https://drive.google.com/uc?export=download&amp;id=1-pre0GELPsrp_YdGkNXZumKLqjW5RycS" target="_blank" rel="noopener noreferrer" data-auth-gate>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>
        Ebook
      </a>
      @else
      <a class="btn btn-primary btn-sm" href="{{ url('/') }}">Open tracker</a>
      @endif
    </div>
  </div>
</header>
<div class="nav-backdrop" id="navBackdrop"></div>
<div class="wrap">

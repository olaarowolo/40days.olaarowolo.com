  <!-- ============ AUTH VIEW ============ -->
  <section id="authView" class="auth-wrap">
    <div class="auth-layout">
      <aside class="auth-aside">
        <h2 class="auth-aside-title">Walk the 40-day journey</h2>
        <p class="auth-aside-lede">A daily purpose-driven devotional. Reflect on each reading, build your streak, and share your &ldquo;step for tomorrow&rdquo; with the community.</p>
        <ul class="auth-points">
          <li><span class="dot"></span> 40 daily reflections with streaks</li>
          <li><span class="dot"></span> Mentor review &amp; per-day comments</li>
          <li><span class="dot"></span> Shared Black Page community</li>
        </ul>
        <p class="auth-aside-lede" style="margin-top:var(--space-md);font-size:.85rem">New here? <a href="{{ route('about') }}">Read about the journey</a>.</p>
      </aside>

      <div class="auth-card">
      <div class="tabs" role="tablist">
        <button type="button" id="tabMentee" class="active" role="tab">Mentee</button>
        <button type="button" id="tabMentor" role="tab">Mentor</button>
      </div>

      <!-- Mentee auth -->
      <div id="menteeAuth">
        <!-- PIN login -->
        <div id="menteePinLogin">
          <h2>Welcome back</h2>
          <p class="sub">Sign in with your email and PIN.</p>
          <form id="pinLoginForm" autocomplete="off">
            <div class="field"><label for="pinLoginEmail">Email</label><input type="email" id="pinLoginEmail" placeholder="you@example.com"></div>
            <div class="field"><label for="pinLoginPin">PIN</label><input type="text" id="pinLoginPin" inputmode="numeric" maxlength="6" placeholder="123456"></div>
            <p class="form-err" id="pinLoginErr"></p>
            <label style="display:flex;align-items:center;gap:8px;margin:0 0 var(--space-sm);font-size:.9rem"><input type="checkbox" id="pinLoginRemember" checked> Keep me signed in for 30 days</label>
            <button type="submit" class="btn btn-primary full">Sign in</button>
          </form>
          <div class="auth-switch">No account yet? <a id="toSignup">Create your account</a></div>
          <div class="auth-switch" style="margin-top:var(--space-sm)"><a id="toForgotPin">Forgot PIN?</a> &middot; <a id="toLinkLogin">Or request a login link by email</a></div>
        </div>

        <!-- Magic-link login (existing fallback) -->
        <div id="menteeLinkLogin" hidden>
          <h2>Login link</h2>
          <p class="sub">Enter your email and we will send a one-time login link.</p>
          <form id="loginForm" autocomplete="off">
            <div class="field"><label for="loginEmail">Email</label><input type="email" id="loginEmail" placeholder="you@example.com"></div>
            <p class="form-err" id="loginErr"></p>
            <button type="submit" class="btn btn-primary full">Email me a login link</button>
          </form>
          <div class="auth-switch">Have a PIN? <a id="toPinLogin">Sign in with PIN</a></div>
        </div>

        <!-- Signup -->
        <div id="menteeSignup" hidden>
          <h2>Begin the journey</h2>
          <p class="sub">Create your private record with a 4 to 6 digit PIN.</p>
          <form id="signupForm" autocomplete="off">
            <div class="field"><label for="suName">Your name</label><input type="text" id="suName" maxlength="40" placeholder="Firstname"></div>
            <div class="field"><label for="suEmail">Email</label><input type="email" id="suEmail" placeholder="you@example.com"></div>
            <div class="field" id="suStartWrap" hidden><label for="suStart">Start date</label><input type="date" id="suStart"></div>
            <div class="field"><label for="suPin">PIN (4-6 digits)</label><input type="text" id="suPin" inputmode="numeric" maxlength="6" placeholder="123456"></div>
            <div class="field"><label for="suPinConfirm">Confirm PIN</label><input type="text" id="suPinConfirm" inputmode="numeric" maxlength="6" placeholder="123456"></div>
            <p class="form-err" id="signupErr"></p>
            <button type="submit" class="btn btn-primary full">Create account</button>
          </form>
          <div class="auth-switch">Already have a record? <a id="toLogin">Sign in with PIN</a></div>
          <div class="expect-box">
            <p class="expect-title">Statement of expectations</p>
            <ul>
              <li>Set aside ~10&ndash;15 minutes daily for the full 40 days &ndash; consistency over perfection.</li>
              <li>Answer each day&rsquo;s three questions honestly; your record is private to you and your mentor.</li>
              <li>Keep your PIN safe and never share it.</li>
              <li>Share on the Black Page only what you&rsquo;re comfortable making public.</li>
              <li>Your mentor will review and comment &ndash; engage respectfully and act on feedback.</li>
            </ul>
          </div>
        </div>
      </div>

      <!-- Mentor auth -->
      <div id="mentorAuth" hidden>
        <h2>Mentor access</h2>
        <p class="sub">Sign in with your mentor email and PIN.</p>
        <form id="mentorPinForm" autocomplete="off">
          <div class="field"><label for="mentorEmail">Mentor email</label><input type="email" id="mentorEmail" placeholder="mentor@example.com"></div>
          <div class="field"><label for="mentorPin">PIN</label><input type="text" id="mentorPin" inputmode="numeric" maxlength="6" placeholder="123456"></div>
          <p class="form-err" id="mentorErr"></p>
          <label style="display:flex;align-items:center;gap:8px;margin:0 0 var(--space-sm);font-size:.9rem"><input type="checkbox" id="mentorRemember" checked> Keep me signed in for 30 days</label>
          <button type="submit" class="btn btn-primary full">Sign in</button>
        </form>
        <div class="auth-switch"><a id="toMentorForgotPin">Forgot PIN?</a> &middot; <a id="toMentorLinkLogin">Request a login link by email</a></div>
        <div id="mentorLinkLogin" hidden>
          <h2>Mentor login link</h2>
          <p class="sub">Enter your mentor email to receive a one-time login link.</p>
          <form id="mentorLoginForm" autocomplete="off">
            <div class="field"><label for="mentorLinkEmail">Mentor email</label><input type="email" id="mentorLinkEmail" placeholder="mentor@example.com"></div>
            <p class="form-err" id="mentorLinkErr"></p>
            <button type="submit" class="btn btn-primary full">Email me a login link</button>
          </form>
          <div class="auth-switch"><a id="toMentorPinLogin">Back to PIN sign in</a></div>
        </div>
      </div>
      </div>
    </div>
  </section>

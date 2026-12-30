  <!-- ============ SETTINGS VIEW ============ -->
  <div id="settingsView" hidden>
    <div class="card" style="margin-bottom:var(--space-lg)">
      <h2>Account</h2>
      <p class="sub" id="settingsSub">Your profile and sign-in details.</p>
      <div class="stats" id="settingsStats">
        <div class="stat"><span class="n" id="settingsName">&ndash;</span><span class="l">Name</span></div>
        <div class="stat"><span class="n" id="settingsRole">&ndash;</span><span class="l">Role</span></div>
        <div class="stat"><span class="n" id="settingsEmail">&ndash;</span><span class="l">Email</span></div>
      </div>
      <div id="mentorNameEdit" hidden>
        <div class="actions" style="margin-top:var(--space-sm)">
          <button type="button" class="btn btn-secondary btn-sm" id="editNameBtn">Edit name</button>
        </div>
        <form id="nameForm" hidden style="margin-top:var(--space-sm)">
          <div class="field">
            <label for="newName">Full name</label>
            <input type="text" id="newName" maxlength="120" autocomplete="name">
          </div>
          <p class="form-err" id="nameErr"></p>
          <div class="actions">
            <button type="submit" class="btn btn-primary btn-sm">Save name</button>
            <button type="button" class="btn btn-ghost btn-sm" id="cancelNameBtn">Cancel</button>
          </div>
        </form>
      </div>
    </div>

    <div class="card" style="margin-bottom:var(--space-lg)">
      <h2>Change PIN</h2>
      <p class="sub">Update the 4&ndash;6 digit PIN you use to sign in.</p>
      <form id="changePinForm" autocomplete="off">
        <div class="field">
          <label for="oldPin">Current PIN</label>
          <input type="password" id="oldPin" inputmode="numeric" maxlength="6" placeholder="Current PIN" />
        </div>
        <div class="field">
          <label for="newPin">New PIN</label>
          <input type="password" id="newPin" inputmode="numeric" maxlength="6" placeholder="New PIN" />
        </div>
        <div class="field">
          <label for="newPinConfirm">Confirm new PIN</label>
          <input type="password" id="newPinConfirm" inputmode="numeric" maxlength="6" placeholder="Confirm new PIN" />
        </div>
        <p class="form-err" id="changePinErr"></p>
        <div class="actions">
          <button type="submit" class="btn btn-primary" id="changePinBtn">Update PIN</button>
        </div>
      </form>
    </div>

    <div class="card" style="margin-bottom:var(--space-lg)">
      <h2>Your data</h2>
      <p class="sub">Download a copy of your reflections and progress.</p>
      <div class="actions">
        <button type="button" class="btn btn-secondary" id="exportBtn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>
          Export my reflections
        </button>
        <button type="button" class="btn btn-ghost" id="exportMyRecordCsv">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>
          Export full record (CSV)
        </button>
      </div>
      <p class="form-err" id="exportErr"></p>
    </div>
  </div>

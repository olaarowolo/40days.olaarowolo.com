<div class="buildtag" id="buildTag"></div>

<div class="toast" id="toast" role="status" aria-live="polite"></div>

<div class="modal-overlay" id="haltModal" hidden>
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="haltTitle">
    <h2 id="haltTitle">Your streak was broken</h2>
    <p id="haltMsg"></p>
    <div class="actions">
      <button type="button" class="btn btn-primary" id="restartBtn">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
        Restart journey
      </button>
      <button type="button" class="btn btn-secondary" id="fillPrevBtn" hidden>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        Fill previous day
      </button>
    </div>
  </div>
</div>

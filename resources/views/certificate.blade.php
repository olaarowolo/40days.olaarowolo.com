<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Certificate of Completion – {{ $name }} | 40 Days Purpose Driven Life</title>
<meta name="robots" content="noindex">
<link rel="icon" type="image/svg+xml" href="{{ asset('favicon.svg') }}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@300;400;600;700&family=Varela+Round&display=swap" rel="stylesheet">
<style>
  :root { --amber:#D97706; --amber-dark:#B45309; --cream:#FFFBEB; --ink:#0F172A; --slate:#475569; }
  * { box-sizing:border-box; }
  body { margin:0; padding:32px 16px; background:var(--cream); font-family:'Nunito Sans',system-ui,sans-serif; color:var(--ink); }
  .cert { max-width:820px; margin:0 auto; background:#fff; border:1px solid #FAEEE1; border-radius:24px; overflow:hidden; box-shadow:0 6px 12px rgba(180,160,120,.18); }
  .band { background:linear-gradient(135deg,#F59E0B,#D97706); padding:28px 24px; text-align:center; }
  .brand { font-family:'Varela Round','Nunito Sans',sans-serif; font-size:24px; color:#000; }
  .brand small { display:block; color:#fff; font-family:'Nunito Sans',sans-serif; font-size:13px; font-weight:600; margin-top:6px; }
  .body { padding:48px 40px; text-align:center; }
  .kicker { font-size:13px; font-weight:700; letter-spacing:2px; text-transform:uppercase; color:var(--amber-dark); margin:0 0 12px; }
  h1 { font-family:'Varela Round','Nunito Sans',sans-serif; font-size:34px; font-weight:400; margin:0 0 8px; }
  .name { font-family:'Varela Round','Nunito Sans',sans-serif; font-size:40px; color:var(--amber); margin:16px 0; }
  .cite { font-size:15px; color:var(--slate); line-height:1.7; max-width:560px; margin:0 auto 24px; }
  .stats { display:flex; gap:16px; justify-content:center; margin:0 0 28px; flex-wrap:wrap; }
  .stat { background:var(--cream); border:1px solid #FAEEE1; border-radius:14px; padding:14px 24px; min-width:140px; }
  .stat b { display:block; font-size:24px; color:var(--amber-dark); }
  .stat span { font-size:12px; color:var(--slate); text-transform:uppercase; letter-spacing:1px; }
  .signatures { display:flex; gap:48px; justify-content:center; margin-top:36px; flex-wrap:wrap; }
  .sig { min-width:200px; }
  .sig .line { border-top:2px solid var(--ink); padding-top:8px; font-weight:700; font-size:14px; }
  .sig .role { font-size:12px; color:var(--slate); margin-top:2px; }
  .foot { background:#FCF6F0; border-top:1px solid #FAEEE1; padding:16px 24px; text-align:center; font-size:12px; color:#6D28D9; }
  .foot code { background:#fff; border:1px solid #FAEEE1; border-radius:6px; padding:2px 8px; }
  .actions { max-width:820px; margin:20px auto 0; text-align:center; display:flex; gap:12px; justify-content:center; flex-wrap:wrap; }
  .actions button { background:var(--amber); color:#000; border:none; font:600 14px 'Nunito Sans',sans-serif; padding:12px 24px; border-radius:12px; cursor:pointer; }
  .actions button.secondary { background:transparent; color:var(--amber-dark); border:2px solid var(--amber); }
  .actions button:disabled { opacity:.6; cursor:wait; }
  @media print {
    body { background:#fff; padding:0; }
    .actions { display:none; }
    .cert { box-shadow:none; }
  }
</style>
</head>
<body>
  <div class="cert">
    <div class="band">
      <div class="brand">40 Days Purpose Driven Life<small>Daily Reflection Tracker by Dr. Ola Arowolo</small></div>
    </div>
    <div class="body">
      <p class="kicker">Certificate of Completion</p>
      <h1>This certifies that</h1>
      <div class="name">{{ $name }}</div>
      <p class="cite">has faithfully completed the <strong>40 Days Purpose Driven Life</strong> journey &ndash; forty days of daily reflection on Dr. Olasunkanmi Arowolo's Transformation Tables, with mentor accountability.</p>
      <div class="stats">
        <div class="stat"><b>{{ $daysDone }}/40</b><span>Days completed</span></div>
        <div class="stat"><b>{{ $longestStreak }}</b><span>Longest streak</span></div>
      </div>
      <div class="signatures">
        <div class="sig">
          <div class="line">Dr. Olasunkanmi Arowolo</div>
          <div class="role">Programme facilitator</div>
        </div>
        @if($mentorName)
        <div class="sig">
          <div class="line">{{ $mentorName }}</div>
          <div class="role">Mentor</div>
        </div>
        @endif
      </div>
    </div>
    <div class="foot">
      Issued {{ $issuedAt?->toDateString() }} &middot; Certificate code <code>{{ $code }}</code>
    </div>
  </div>
  <div class="actions">
    <button onclick="window.print()">Print / save as PDF</button>
    <button type="button" class="secondary" id="savePngBtn" data-code="{{ $code }}">Save as PNG</button>
  </div>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
  <script src="{{ asset('js/certificate.js') }}" defer></script>
</body>
</html>

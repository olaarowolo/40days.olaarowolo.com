(function(){
  "use strict";
  var TOTAL_DAYS = 40;
  var hasServer = !!(window.HTTP_API_BASE || (typeof google !== "undefined" && google.script && google.script.run));

  var LS = {
    mentees: "pdp.mentees",
    mentors: "pdp.mentors",
    responses: "pdp.responses",
    responsesArchive: "pdp.responsesArchive",
    blackpage: "pdp.blackpage",
    comments: "pdp.comments",
    approvals: "pdp.approvals",
    subapprovals: "pdp.subapprovals",
    session: "pdp.session",
    auth: "pdp.auth",
    draft: "pdp.draft"
  };

  function readJSON(key, fallback){ try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch(e){ return fallback; } }
  function writeJSON(key, val){ try { localStorage.setItem(key, JSON.stringify(val)); } catch(e){} }
  function $(id){ return document.getElementById(id); }
  function uuid(){ return (hasServer && Utilities) ? "" : (Date.now().toString(36) + Math.random().toString(36).slice(2)); }

  function localApprovals(){ return readJSON(LS.approvals, {}); }
  function localSubApprovals(){ return readJSON(LS.subapprovals, {}); }
  function localAwaitingApproval(menteeId, currentDay, completed){
    var approved = {};
    var sa = localSubApprovals();
    Object.keys(sa).forEach(function(k){ (sa[k]||[]).forEach(function(a){ if(String(a.MenteeId||a.menteeId||'')===String(menteeId) && String(a.Approved||'').toLowerCase()==='yes'){ approved[parseInt(a.Day||a.day,10)]=true; } }); });
    var backdated = {};
    var ap = localApprovals();
    Object.keys(ap).forEach(function(k){ (ap[k]||[]).forEach(function(a){ if(String(a.MenteeId||a.menteeId||'')===String(menteeId) && String(a.Used||'').toLowerCase()==='yes'){ backdated[parseInt(a.Day||a.day,10)]=true; } }); });
    var out = [];
    Object.keys(completed||{}).forEach(function(k){ var d=parseInt(k,10); if(d<currentDay && backdated[d] && !approved[d]) out.push(d); });
    return out.sort(function(a,b){ return a-b; });
  }
  function parseDateOnlyLocal(v){
    if (v instanceof Date) return v;
    var s = String(v || '');
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    var d = new Date(s);
    return isNaN(d.getTime()) ? new Date() : d;
  }
  function currentDayFromStartLocal(mentee){
    var start = parseDateOnlyLocal((mentee && mentee.startDate) || (mentee && mentee.createdAt) || new Date());
    var today = new Date(); var dayMs = 86400000;
    var s0 = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
    var t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    var cd = Math.round((t0 - s0) / dayMs);
    return Math.max(0, Math.min(TOTAL_DAYS, cd));
  }

  var session = { token: null, role: null, firstName: "", email: "" };
  var pendingInviteToken = null;
  var pendingInviteStartDate = null;

  function toast(msg){
    var t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(function(){ t.classList.remove("show"); }, 2200);
  }

  function callServer(fn){
    var args = Array.prototype.slice.call(arguments, 1);
    if (window.HTTP_API_BASE) return httpCall(fn, args);
    return new Promise(function(resolve, reject){
      if(!hasServer){ reject(new Error("no-server")); return; }
      google.script.run.withSuccessHandler(function(res){
        if(res == null) res = { ok:false, error:"Empty response from server." };
        if(res.ok === false && res.error && /session required|session expired/i.test(res.error)){
          try { toast(fn === "saveMenteeDay" ? "Session expired \u2014 your draft is saved and will be restored after sign in" : res.error); } catch(e){}
          try { signOut(); } catch(e){}
        }
        resolve(res);
      }).withFailureHandler(reject)[fn].apply(null, args);
    });
  }

  // Laravel backend transport: POST /api/server/{fn} with the positional
  // arguments as a JSON array; the server always answers {ok:...}.
  function httpCall(fn, args){
    return fetch(window.HTTP_API_BASE + "/" + encodeURIComponent(fn), {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(args),
      credentials: "same-origin"
    }).then(function(r){
      return r.json();
    }).then(function(res){
      if(res == null) res = { ok:false, error:"Empty response from server." };
      if(res.ok === false && res.error && /session required|session expired/i.test(res.error)){
        try { toast(fn === "saveMenteeDay" ? "Session expired \u2014 your draft is saved and will be restored after sign in" : res.error); } catch(e){}
        try { signOut(); } catch(e){}
      }
      return res;
    });
  }

  // ---------- Local (preview) backend ----------
  function localMentees(){ return readJSON(LS.mentees, {}); }
  function localResponses(){ return readJSON(LS.responses, {}); }
  function localComments(){ return readJSON(LS.comments, {}); }
  function localMentors(){
    var m = readJSON(LS.mentors, null);
    if(!m){
      var email = "olaarowolo.uk@gmail.com", salt = "default-salt";
      m = {}; m[email] = { mentorId:"default", firstName:"Mentor", email:email, salt:salt, pinHash:hashPinLocal("1234", salt), createdAt:new Date().toISOString() };
      writeJSON(LS.mentors, m);
    }
    return m;
  }

  function hashPinLocal(pin, salt){
    var s = salt + "|" + pin, h = 0;
    for (var i=0;i<s.length;i++){ h = ((h<<5)-h + s.charCodeAt(i)) | 0; }
    return "h" + (h >>> 0).toString(16);
  }
  function localResolve(token){
    var raw;
    try { raw = JSON.parse(sessionStorage.getItem(LS.session) || "null"); } catch(e){ raw = null; }
    if(!raw || raw.token !== token) return null;
    return raw;
  }
  function localIssue(kind, id){
    var token = "local-" + Date.now().toString(36) + Math.random().toString(36).slice(2);
    var raw = { token: token, kind: kind, id: id };
    try { sessionStorage.setItem(LS.session, JSON.stringify(raw)); } catch(e){}
    session.token = token; session.role = kind;
    return token;
  }

  var api = {
    createMentee: function(p){
      if(hasServer) return callServer("createMentee", p);
      var mentees = localMentees();
      var email = String(p.email||"").trim().toLowerCase();
      var pin = String(p.pin||"");
      var invite = null;
      if(p.inviteToken){
        var iraw; try { iraw = localStorage.getItem("pdp.invite."+p.inviteToken); } catch(e){}
        if(!iraw) return Promise.resolve({ok:false,error:"This invite link is invalid or has expired."});
        try { invite = JSON.parse(iraw); } catch(e){ invite = null; }
        if(!invite || invite.used || (invite.expiresAt && Date.now()>invite.expiresAt)) return Promise.resolve({ok:false,error:"This invite link is invalid or has expired."});
        if(email && email !== invite.email) return Promise.resolve({ok:false,error:"This invite was issued for a different email."});
        email = invite.email;
        if(!String(p.firstName||"").trim()) p.firstName = invite.firstName;
      }
      if(!p.firstName) return Promise.resolve({ok:false,error:"Please enter your name."});
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Promise.resolve({ok:false,error:"Please enter a valid email."});
      if(!/^\d{4,6}$/.test(pin)) return Promise.resolve({ok:false,error:"PIN must be 4 to 6 digits."});
      if(mentees[email]) return Promise.resolve({ok:false,error:"An account with that email already exists."});
      var id = "m-" + Date.now().toString(36) + Math.random().toString(36).slice(2);
      var salt = "local-" + Date.now().toString(36);
      mentees[email] = { menteeId:id, firstName:p.firstName, email:email, salt:salt, pinHash:hashPinLocal(pin, salt), createdAt:new Date().toISOString(), lastAccessAt:null, mentorEmail: invite ? invite.mentorEmail : "olaarowolo.uk@gmail.com", restartedAt:null, startDate: invite ? (invite.startDate||null) : null };
      writeJSON(LS.mentees, mentees);
      if(invite){ invite.used = true; try { localStorage.setItem("pdp.invite."+p.inviteToken, JSON.stringify(invite)); } catch(e){} }
      var token = localIssue("mentee", id);
      return Promise.resolve({ok:true, menteeId:id, firstName:p.firstName, email:email, role:"mentee", token:token});
    },
    createInvite: function(p){
      if(hasServer) return callServer("createInvite", { token: session.token, firstName: p.firstName, email: p.email, startDate: p.startDate });
      p = p || {};
      var email = String(p.email||"").trim().toLowerCase();
      var firstName = String(p.firstName||"").trim();
      if(!firstName) return Promise.resolve({ok:false,error:"Please enter the mentee's name."});
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Promise.resolve({ok:false,error:"Please enter a valid email."});
      if(localMentees()[email]) return Promise.resolve({ok:false,error:"An account with that email already exists."});
      var token = "local-" + Date.now().toString(36) + Math.random().toString(36).slice(2);
      var data = { firstName:firstName, email:email, mentorEmail:(session.email||"olaarowolo.uk@gmail.com").toLowerCase(), startDate:p.startDate||null, used:false, expiresAt: Date.now()+7*24*60*60*1000 };
      try { localStorage.setItem("pdp.invite."+token, JSON.stringify(data)); } catch(e){}
      var url = location.origin + location.pathname + "?invite=" + token;
      return Promise.resolve({ok:true, email:email, previewLink:url});
    },
    claimInvite: function(token){
      if(hasServer) return callServer("claimInvite", token);
      var raw; try { raw = localStorage.getItem("pdp.invite."+token); } catch(e){}
      if(!raw) return Promise.resolve({ok:false,error:"This invite link is invalid or has expired."});
      var data; try { data = JSON.parse(raw); } catch(e){ return Promise.resolve({ok:false,error:"This invite link is invalid or has expired."}); }
      if(!data || data.used || (data.expiresAt && Date.now()>data.expiresAt)) return Promise.resolve({ok:false,error:"This invite link is invalid or has expired."});
      return Promise.resolve({ok:true, firstName:data.firstName, email:data.email, mentorEmail:data.mentorEmail, startDate:data.startDate||null});
    },
    requestLogin: function(p){
      if(hasServer) return callServer("requestLogin", p);
      var role = (p.role === "mentor") ? "mentor" : "mentee";
      var email = String(p.email||"").trim().toLowerCase();
      var token = "local-" + Date.now().toString(36) + Math.random().toString(36).slice(2);
      try { localStorage.setItem("pdp.login."+token, role+":"+email); } catch(e){}
      return Promise.resolve({ok:true, previewLink: "?login="+token});
    },
    claimLogin: function(token){
      if(hasServer) return callServer("claimLogin", token);
      var raw; try { raw = localStorage.getItem("pdp.login."+token); } catch(e){}
      if(!raw) return Promise.resolve({ok:false,error:"This login link is invalid or has expired."});
      try { localStorage.removeItem("pdp.login."+token); } catch(e){}
      var i = raw.indexOf(":");
      var role = raw.slice(0,i), email = raw.slice(i+1);
      if(role === "mentor"){
        var m = localMentors()[email];
        if(!m) return Promise.resolve({ok:false,error:"Account not found."});
        return Promise.resolve({ok:true, role:"mentor", token:localIssue("mentor","mentor"), email:email, firstName:m.firstName});
      }
      var mentees = localMentees();
      if(!mentees[email]) return Promise.resolve({ok:false,error:"Account not found."});
      var mm = mentees[email];
      return Promise.resolve({ok:true, role:"mentee", token:localIssue("mentee", mm.menteeId), email:email, firstName:mm.firstName});
    },
    verifyPin: function(p){
      if(hasServer) return callServer("verifyPin", p);
      var role = (p.role === "mentor") ? "mentor" : "mentee";
      var email = String(p.email||"").trim().toLowerCase();
      var pin = String(p.pin||"");
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Promise.resolve({ok:false,error:"Enter a valid email."});
      if(!/^\d{4,6}$/.test(pin)) return Promise.resolve({ok:false,error:"Enter a valid PIN."});
      if(role === "mentor"){
        var m = localMentors()[email];
        if(!m) return Promise.resolve({ok:false,error:"Account not found."});
        if(!m.pinHash) return Promise.resolve({ok:false,error:"No PIN is set for this mentor account."});
        if(hashPinLocal(pin, m.salt) !== m.pinHash) return Promise.resolve({ok:false,error:"Incorrect PIN."});
        return Promise.resolve({ok:true, id: m.mentorId, firstName: m.firstName||"", email: email});
      }
      var mentees = localMentees(); var mm = null; var keys = Object.keys(mentees);
      for(var k=0;k<keys.length;k++){ if(String(mentees[keys[k]].email).toLowerCase() === email){ mm = mentees[keys[k]]; break; } }
      if(!mm) return Promise.resolve({ok:false,error:"Account not found."});
      if(!mm.pinHash) return Promise.resolve({ok:false,error:"No PIN is set for this account. Request a login link instead."});
      if(hashPinLocal(pin, mm.salt) !== mm.pinHash) return Promise.resolve({ok:false,error:"Incorrect PIN."});
      return Promise.resolve({ok:true, id: mm.menteeId, firstName: mm.firstName||"", email: email});
    },
    loginWithPin: function(p){
      if(hasServer) return callServer("loginWithPin", p);
      var role = (p.role === "mentor") ? "mentor" : "mentee";
      var email = String(p.email||"").trim().toLowerCase();
      var pin = String(p.pin||"");
      function localPendingReset(){
        var raw; try { raw = JSON.parse(localStorage.getItem("pdp.pinreset." + email) || "null"); } catch(e){ raw = null; }
        if(!raw || !raw.exp || raw.exp < Date.now()){
          try { localStorage.removeItem("pdp.pinreset." + email); } catch(e){}
          return null;
        }
        return raw;
      }
      var pending = localPendingReset();
      var check;
      if(role === "mentor"){
        var m = localMentors()[email];
        if(!m) return Promise.resolve({ok:false,error:"Account not found."});
        if(pending){
          if(hashPinLocal(pin, pending.salt) !== pending.hash) return Promise.resolve({ok:false,error:"Incorrect PIN."});
          m.salt = pending.salt; m.pinHash = pending.hash; writeJSON(LS.mentors, localMentors());
          try { localStorage.removeItem("pdp.pinreset." + email); } catch(e){}
          check = { ok:true, id: m.mentorId, firstName: m.firstName||"", email: email, resetPin: true };
        } else {
          if(!m.pinHash) return Promise.resolve({ok:false,error:"No PIN is set for this mentor account."});
          if(hashPinLocal(pin, m.salt) !== m.pinHash) return Promise.resolve({ok:false,error:"Incorrect PIN."});
          check = { ok:true, id: m.mentorId, firstName: m.firstName||"", email: email };
        }
      } else {
        var mentees = localMentees(); var mm = null; var keys = Object.keys(mentees);
        for(var k=0;k<keys.length;k++){ if(String(mentees[keys[k]].email).toLowerCase() === email){ mm = mentees[keys[k]]; break; } }
        if(!mm) return Promise.resolve({ok:false,error:"Account not found."});
        if(pending){
          if(hashPinLocal(pin, pending.salt) !== pending.hash) return Promise.resolve({ok:false,error:"Incorrect PIN."});
          mm.salt = pending.salt; mm.pinHash = pending.hash; writeJSON(LS.mentees, mentees);
          try { localStorage.removeItem("pdp.pinreset." + email); } catch(e){}
          mm.lastAccessAt = new Date().toISOString(); writeJSON(LS.mentees, mentees);
          check = { ok:true, id: mm.menteeId, firstName: mm.firstName||"", email: email, resetPin: true };
        } else {
          if(!mm.pinHash) return Promise.resolve({ok:false,error:"No PIN is set for this account. Request a login link instead."});
          if(hashPinLocal(pin, mm.salt) !== mm.pinHash) return Promise.resolve({ok:false,error:"Incorrect PIN."});
          mm.lastAccessAt = new Date().toISOString(); mentees[mm.email] = mm; writeJSON(LS.mentees, mentees);
          check = { ok:true, id: mm.menteeId, firstName: mm.firstName||"", email: email };
        }
      }
      if(!check.ok) return Promise.resolve(check);
      var token = localIssue(role, check.id);
      return Promise.resolve({ok:true, role:role, token:token, firstName:check.firstName, email:email, resetPin:!!check.resetPin});
    },
    requestPinReset: function(p){
      if(hasServer) return callServer("requestPinReset", p);
      var email = String(p.email||"").trim().toLowerCase();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Promise.resolve({ok:false,error:"Enter a valid email."});
      var tempPin = String(Math.floor(100000 + Math.random() * 900000));
      var salt = "local-" + Date.now().toString(36);
      var reset = { hash: hashPinLocal(tempPin, salt), salt: salt, exp: Date.now() + 15*60*1000 };
      try { localStorage.setItem("pdp.pinreset." + email, JSON.stringify(reset)); } catch(e){}
      return Promise.resolve({ok:true, previewPin: tempPin});
    },
    changePin: function(p){
      if(hasServer) return callServer("changePin", p);
      var token = String(p.token||"");
      var role = (p.role === "mentor") ? "mentor" : "mentee";
      var email = String(p.email||"").trim().toLowerCase();
      var oldPin = String(p.oldPin||"");
      var newPin = String(p.newPin||"");
      if(!/^\d{4,6}$/.test(newPin)) return Promise.resolve({ok:false,error:"New PIN must be 4 to 6 digits."});
      var raw;
      try { raw = JSON.parse(sessionStorage.getItem(LS.session) || "null"); } catch(e){ raw = null; }
      if(!raw || raw.token !== token || raw.role !== role) return Promise.resolve({ok:false,error:"Session required. Sign in again."});
      var verified = false;
      if(role === "mentor"){
        var m = localMentors()[email];
        if(!m || !m.pinHash || hashPinLocal(oldPin, m.salt) !== m.pinHash) return Promise.resolve({ok:false,error:"Incorrect PIN."});
        verified = true;
      } else {
        var mentees = localMentees(); var mm = null; var keys = Object.keys(mentees);
        for(var k=0;k<keys.length;k++){ if(String(mentees[keys[k]].email).toLowerCase() === email){ mm = mentees[keys[k]]; break; } }
        if(!mm || !mm.pinHash || hashPinLocal(oldPin, mm.salt) !== mm.pinHash) return Promise.resolve({ok:false,error:"Incorrect PIN."});
        verified = mm;
      }
      if(!verified) return Promise.resolve({ok:false,error:"Incorrect PIN."});
      var salt = "local-" + Date.now().toString(36);
      if(role === "mentor"){
        var mentors = localMentors(); mentors[email].salt = salt; mentors[email].pinHash = hashPinLocal(newPin, salt); writeJSON(LS.mentors, mentors);
      } else {
        verified.salt = salt; verified.pinHash = hashPinLocal(newPin, salt); mentees[verified.email] = verified; writeJSON(LS.mentees, mentees);
      }
      return Promise.resolve({ok:true});
    },
    buildInfo: function(){
      if(hasServer) return callServer("buildInfo");
      return Promise.resolve({ version: "local" });
    },
    listMentors: function(){
      if(hasServer) return callServer("listMentors", session.token);
      var out = Object.keys(localMentors()).map(function(e){ var m=localMentors()[e]; return { mentorId:m.menteeId||m.mentorId, firstName:m.firstName, email:m.email }; });
      return Promise.resolve({ok:true, mentors:out});
    },
    reassignMentee: function(p){
      if(hasServer) return callServer("reassignMentee", session.token, p);
      var target = String(p.mentorEmail||"").trim().toLowerCase();
      if(!localMentors()[target]) return Promise.resolve({ok:false,error:"Target mentor not found."});
      var mentees = localMentees(); var m = findMenteeById(p.menteeId);
      if(!m) return Promise.resolve({ok:false,error:"Mentee not found."});
      m.mentorEmail = target; mentees[m.email] = m; writeJSON(LS.mentees, mentees);
      return Promise.resolve({ok:true, mentorEmail:target});
    },
    setStartDate: function(p){
      if(hasServer) return callServer("setStartDate", session.token, p);
      var me = localResolve(session.token); if(!me || me.kind!=="mentor") return Promise.resolve({ok:false,error:"Mentor session required."});
      var mentees = localMentees(); var m = findMenteeById(p.menteeId);
      if(!m) return Promise.resolve({ok:false,error:"Mentee not found."});
      m.startDate = p.startDate || null; mentees[m.email] = m; writeJSON(LS.mentees, mentees);
      return Promise.resolve({ok:true, startDate:p.startDate});
    },
    signOut: function(){
      if(hasServer && session.token) return callServer("signOut", session.token);
      try { sessionStorage.removeItem(LS.session); } catch(e){}
      session = { token:null, role:null, firstName:"", email:"" };
      return Promise.resolve({ok:true});
    },
    enrollBeyondSuccess: function(){
      if(hasServer) return callServer("enrollBeyondSuccess", session.token);
      return Promise.resolve({ok:false,error:"Beyond Success enrolment requires the hosted tracker."});
    },
    restartJourney: function(){
      if(hasServer) return callServer("restartJourney", session.token);
      var me = localResolve(session.token); if(!me) return Promise.resolve({ok:false,error:"Session expired."});
      var m = findMenteeById(me.id);
      if(m){
        var all = localResponses();
        var rows = all[me.id] || {};
        var keys = Object.keys(rows);
        if(keys.length){
          var archive = readJSON(LS.responsesArchive, []);
          var attempt = 1;
          archive.forEach(function(r){
            if(String(r.MenteeId) === String(me.id) && parseInt(r.AttemptNo, 10) >= attempt) attempt = parseInt(r.AttemptNo, 10) + 1;
          });
          var at = new Date().toISOString();
          keys.forEach(function(d){
            var r = Object.assign({}, rows[d]);
            r.MenteeId = me.id; r.AttemptNo = attempt; r.ArchivedAt = at;
            archive.push(r);
          });
          writeJSON(LS.responsesArchive, archive);
          delete all[me.id];
          writeJSON(LS.responses, all);
        }
        m.restartedAt = new Date().toISOString();
        m.startDate = m.restartedAt;
        var ms = localMentees(); ms[m.email] = m; writeJSON(LS.mentees, ms);
      }
      return Promise.resolve({ok:true});
    },
    getProgress: function(){
      if(hasServer) return callServer("getMenteeProgress", session.token);
      var me = localResolve(session.token); if(!me) return Promise.resolve({ok:false,error:"Session expired."});
      var all = localResponses(); var rows = all[me.id] || {};
      var completed = {}; Object.keys(rows).forEach(function(d){ completed[d]=true; });
      var count = Math.min(Object.keys(completed).length, TOTAL_DAYS);
      var m = findMenteeById(me.id);
      var current = currentDayFromStartLocal(m);
      var st = computeStreak(completed);
      var arr = Object.keys(rows).map(function(d){ return rows[d]; });
      var cal = localCalStats(arr);
      var mentorEmail = m ? (m.mentorEmail || "") : "";
      var mentorRec = mentorEmail ? localMentors()[mentorEmail] : null;
      var mentorName = mentorRec ? (mentorRec.firstName || "") : "";
      var ap = localApprovals(); var approved = [];
      Object.keys(ap).forEach(function(k){ (ap[k]||[]).forEach(function(a){ if(String(a.MenteeId||a.menteeId||'')===String(me.id) && String(a.Used||'').toLowerCase()!=='yes'){ var d=parseInt(a.Day||a.day,10); if(d>=0&&d<=TOTAL_DAYS) approved.push(d); } }); });
      return Promise.resolve({ok:true, total:TOTAL_DAYS, completed:completed, completedCount:count, currentDay:current, currentStreak:st.current, longestStreak:st.longest, calendarStreak:cal.current, bestCalendarStreak:cal.longest, lastSubmitDate:cal.lastKey, submittedToday: cal.lastKey===cal.todayKey, streakBroken: cal.broken, firstName:m?m.firstName:"", email:m?m.email:"", mentorEmail:mentorEmail, mentorName:mentorName, approvedBackdates:approved, awaitingApproval:localAwaitingApproval(me.id, current, completed)});
    },
    getDay: function(day){
      if(hasServer) return callServer("getMenteeDay", session.token, day);
      var me = localResolve(session.token); if(!me) return Promise.resolve({ok:false,error:"Session expired."});
      var rows = localResponses()[me.id] || {};
      var comments = (localComments()[me.id] || {})[day] || [];
      return Promise.resolve({ok:true, day:day, response: rows[day] || null, comments: comments});
    },
    saveDay: function(payload){
      if(hasServer) return callServer("saveMenteeDay", session.token, payload);
      var me = localResolve(session.token); if(!me) return Promise.resolve({ok:false,error:"Session expired."});
      var day = parseInt(payload.day, 10);
      if (!(day >= 0 && day <= TOTAL_DAYS)) return Promise.resolve({ok:false,error:"Invalid day."});
      var m = findMenteeById(me.id);
      var currentDay = currentDayFromStartLocal(m);
      if (day > currentDay) return Promise.resolve({ok:false,error:"You can only fill today's day (" + currentDay + ")."});
      if (day < currentDay) {
        var ap = localApprovals(); var found = null;
        Object.keys(ap).forEach(function(k){ (ap[k]||[]).forEach(function(a){ if(!found && String(a.MenteeId||a.menteeId||'')===String(me.id) && parseInt(a.Day||a.day,10)===day && String(a.Used||'').toLowerCase()!=='yes'){ found = a; } }); });
        if(!found) return Promise.resolve({ok:false,error:"Filling day " + day + " requires mentor approval."});
        found.Used = 'yes';
        try { writeJSON(LS.approvals, ap); } catch(e){}
      }
      var all = localResponses(); all[me.id] = all[me.id] || {};
      if (all[me.id][payload.day]) return Promise.resolve({ok:false,error:"Day " + day + " is already submitted and can no longer be edited."});
      var now = new Date().toISOString();
      var existing = all[me.id][payload.day];
      all[me.id][payload.day] = {
        day: payload.day, firstName: (findMenteeById(me.id)||{}).firstName || "",
        whatIsGodSaying: payload.whatIsGodSaying, howToApply: payload.howToApply,
        stepTomorrow: payload.stepTomorrow, otherReflections: payload.otherReflections,
        remarks: (payload.remarks !== undefined ? payload.remarks : (existing ? existing.remarks : "")), remarksAddedAt: null, remarksUpdatedAt: null, submittedAt: existing?existing.submittedAt:now, updatedAt: now
      };
      writeJSON(LS.responses, all);
      var mm = findMenteeById(me.id);
      if(mm){ mm.lastAccessAt = now; var ms = localMentees(); ms[mm.email] = mm; writeJSON(LS.mentees, ms); }
      return Promise.resolve({ok:true, day:payload.day, submittedAt:now, updatedAt:now});
    },
    share: function(payload){
      if(hasServer) return callServer("shareMenteeBlackPage", session.token, payload);
      var me = localResolve(session.token); if(!me) return Promise.resolve({ok:false,error:"Session expired."});
      var posts = readJSON(LS.blackpage, []);
      var m = findMenteeById(me.id);
      posts.push({ firstName: m?m.firstName:"A traveler", day: payload.day, thirdQuestion: payload.thirdQuestion, createdAt: new Date().toISOString() });
      writeJSON(LS.blackpage, posts);
      return Promise.resolve({ok:true});
    },
    getBlackPage: function(){
      if(hasServer) return callServer("getBlackPage", session.token);
      return Promise.resolve(readJSON(LS.blackpage, []));
    },
    exportMenteesCsv: function(){
      if(hasServer) return callServer("exportMenteesCsv", session.token);
      return Promise.resolve({ok:false,error:"CSV export requires the hosted tracker."});
    },
    exportMyRecordCsv: function(){
      if(hasServer) return callServer("exportMyRecordCsv", session.token);
      return Promise.resolve({ok:false,error:"CSV export requires the hosted tracker."});
    },
    exportMenteeRecordCsv: function(menteeId){
      if(hasServer) return callServer("exportMenteeRecordCsv", session.token, menteeId);
      return Promise.resolve({ok:false,error:"CSV export requires the hosted tracker."});
    },
    exportMenteeArchiveCsv: function(menteeId){
      if(hasServer) return callServer("exportMenteeArchiveCsv", session.token, menteeId);
      return Promise.resolve({ok:false,error:"CSV export requires the hosted tracker."});
    },
    resendCompletionEmails: function(menteeId){
      if(hasServer) return callServer("resendCompletionEmails", session.token, menteeId);
      return Promise.resolve({ok:false,error:"Resend requires the hosted tracker."});
    },
    updateMentorName: function(name){
      if(hasServer) return callServer("updateMentorName", session.token, name);
      return Promise.resolve({ok:false,error:"Profile editing requires the hosted tracker."});
    },
    listMentees: function(){
      if(hasServer) return callServer("listMentees", session.token);
      var mentees = localMentees(); var all = localResponses();
      var meEmail = (session.email||"").toLowerCase();
      var out = Object.keys(mentees).map(function(email){
        var m = mentees[email];
        if(String(m.mentorEmail||"olaarowolo.uk@gmail.com").toLowerCase() !== meEmail) return null;
        var rows = all[m.menteeId] || {}; var completed={};
        Object.keys(rows).forEach(function(d){ completed[d]=true; });
        var st = computeStreak(completed);
        var lastAt = m.lastAccessAt || lastActivityFromRows(rows);
        return { menteeId:m.menteeId, firstName:m.firstName, email:m.email, mentorEmail:m.mentorEmail||"olaarowolo.uk@gmail.com", createdAt:m.createdAt, lastAccessAt:lastAt, daysDone:Math.min(Object.keys(completed).length, TOTAL_DAYS), currentStreak:st.current, longestStreak:st.longest, currentDay:1 };
      }).filter(Boolean);
      return Promise.resolve({ok:true, mentees:out});
    },
    getMenteeRecord: function(menteeId){
      if(hasServer) return callServer("getMenteeRecord", session.token, menteeId);
      var m = findMenteeById(menteeId); if(!m) return Promise.resolve({ok:false,error:"Not found."});
      if(String(m.mentorEmail||"olaarowolo.uk@gmail.com").toLowerCase() !== (session.email||"").toLowerCase()) return Promise.resolve({ok:false,error:"This mentee is not assigned to you."});
      var rows = localResponses()[menteeId] || {}; var comments = localComments()[menteeId] || {};
      var responses = Object.keys(rows).map(function(d){ return rows[d]; });
      var flat = []; Object.keys(comments).forEach(function(d){ (comments[d]||[]).forEach(function(c){ flat.push({day:Number(d), comment:c.comment, createdAt:c.createdAt}); }); });
      var completed = {}; responses.forEach(function(r){ completed[r.day]=true; });
      var st = computeStreak(completed);
      var lastAt = m.lastAccessAt || lastActivityFromRows(rows);
      var cur = currentDayFromStartLocal(m);
      var ap = localApprovals(); var approved = [];
      Object.keys(ap).forEach(function(k){ (ap[k]||[]).forEach(function(a){ if(String(a.MenteeId||a.menteeId||'')===menteeId && String(a.Used||'').toLowerCase()!=='yes'){ var d=parseInt(a.Day||a.day,10); if(d>=0&&d<=TOTAL_DAYS) approved.push(d); } }); });
      return Promise.resolve({ok:true, mentee:{ menteeId:m.menteeId, firstName:m.firstName, email:m.email, mentorEmail:m.mentorEmail||"olaarowolo.uk@gmail.com", createdAt:m.createdAt, lastAccessAt:lastAt, startDate:m.startDate||null }, responses:responses, comments:flat, progress:{ completed:completed, completedCount:Math.min(Object.keys(completed).length, TOTAL_DAYS), currentDay:cur, currentStreak:st.current, longestStreak:st.longest, approvedBackdates:approved, awaitingApproval:localAwaitingApproval(menteeId, cur, completed) }});
    },
    addComment: function(payload){
      if(hasServer) return callServer("addComment", session.token, payload);
      var me = localResolve(session.token); if(!me || me.kind!=="mentor") return Promise.resolve({ok:false,error:"Mentor session required."});
      var all = localComments(); all[payload.menteeId] = all[payload.menteeId] || {};
      all[payload.menteeId][payload.day] = all[payload.menteeId][payload.day] || [];
      all[payload.menteeId][payload.day].push({ comment: payload.comment, author: "mentor", createdAt: new Date().toISOString() });
      writeJSON(LS.comments, all);
      return Promise.resolve({ok:true});
    },
    addMenteeComment: function(payload){
      if(hasServer) return callServer("addMenteeComment", session.token, payload);
      var me = localResolve(session.token); if(!me || me.kind!=="mentee") return Promise.resolve({ok:false,error:"Mentee session required."});
      var day = parseInt(payload.day, 10);
      if (!(day >= 0 && day <= TOTAL_DAYS)) return Promise.resolve({ok:false,error:"Invalid day."});
      var text = String(payload.comment || "").trim();
      if(!text) return Promise.resolve({ok:false,error:"Comment cannot be empty."});
      var all = localComments(); all[me.id] = all[me.id] || {};
      all[me.id][day] = all[me.id][day] || [];
      var entry = { comment: text, author: "mentee", createdAt: new Date().toISOString() };
      all[me.id][day].push(entry);
      writeJSON(LS.comments, all);
      return Promise.resolve({ok:true, comment: entry});
    },
    saveMentorRemark: function(payload){
      if(hasServer) return callServer("saveMentorRemark", session.token, payload);
      var me = localResolve(session.token); if(!me || me.kind!=="mentor") return Promise.resolve({ok:false,error:"Mentor session required."});
      var all = localResponses(); all[payload.menteeId] = all[payload.menteeId] || {};
      var row = all[payload.menteeId][payload.day];
      if(!row) return Promise.resolve({ok:false,error:"No reflection found for this day."});
      var hadRemarks = String(row.remarks || '').trim() !== '';
      var now = new Date().toISOString();
      row.remarks = String(payload.remarks || '');
      if(hadRemarks){ row.remarksUpdatedAt = now; }
      else { row.remarksAddedAt = now; row.remarksUpdatedAt = null; }
      writeJSON(LS.responses, all);
      return Promise.resolve({ok:true});
    },
    approveBackdate: function(payload){
      if(hasServer) return callServer("approveBackdate", session.token, payload);
      var me = localResolve(session.token); if(!me || me.kind!=="mentor") return Promise.resolve({ok:false,error:"Mentor session required."});
      var ap = localApprovals(); ap[payload.menteeId] = ap[payload.menteeId] || [];
      ap[payload.menteeId].push({ ApprovalId: uuid(), MenteeId: payload.menteeId, MentorEmail: session.email, Day: payload.day, CreatedAt: new Date().toISOString(), Used: 'no' });
      writeJSON(LS.approvals, ap);
      return Promise.resolve({ok:true});
    },
    approveSubmission: function(payload){
      if(hasServer) return callServer("approveSubmission", session.token, payload);
      var me = localResolve(session.token); if(!me || me.kind!=="mentor") return Promise.resolve({ok:false,error:"Mentor session required."});
      var sa = localSubApprovals(); sa[payload.menteeId] = sa[payload.menteeId] || [];
      var existing = null;
      sa[payload.menteeId].forEach(function(a){ if(parseInt(a.Day||a.day,10)===parseInt(payload.day,10)) existing=a; });
      if(existing){ existing.Approved = 'yes'; }
      else { sa[payload.menteeId].push({ ApprovalId: uuid(), MenteeId: payload.menteeId, MentorEmail: session.email, Day: payload.day, CreatedAt: new Date().toISOString(), Approved: 'yes' }); }
      writeJSON(LS.subapprovals, sa);
      return Promise.resolve({ok:true});
    },
    getMentorActivity: function(){
      if(hasServer) return callServer("getMentorActivity", session.token);
      var me = localResolve(session.token); if(!me || me.kind!=="mentor") return Promise.resolve({ok:false,error:"Mentor session required."});
      var mentees = localMentees(); var rows = localResponses();
      var activity = [];
      Object.keys(mentees).forEach(function(email){
        var m = mentees[email];
        if(String(m.mentorEmail||"olaarowolo.uk@gmail.com").toLowerCase() !== (session.email||"").toLowerCase()) return;
        var rrows = rows[m.menteeId] || {};
        Object.keys(rrows).forEach(function(d){
          var r = rrows[d];
          activity.push({ menteeId:m.menteeId, firstName:m.firstName, day:Number(d), stepTomorrow:r.stepTomorrow||"", submittedAt:r.submittedAt||null, updatedAt:r.updatedAt||r.submittedAt||null });
        });
      });
      return Promise.resolve({ok:true, activity:activity});
    },
    sendManualReminder: function(p){
      if(hasServer) return callServer("sendManualReminder", session.token, p.menteeId);
      return Promise.resolve({ok:false, error:"Reminders require the server."});
    },
    delistMentee: function(p){
      if(hasServer) return callServer("delistMentee", session.token, { menteeId: p.menteeId, pin: p.pin });
      return Promise.resolve({ok:false, error:"Delisting requires the server."});
    },
    getMessages: function(){
      if(hasServer) return callServer("getMessages", session.token);
      return Promise.resolve({ok:true, messages:[]});
    }
  };

  function findMenteeById(id){
    var mentees = localMentees();
    var keys = Object.keys(mentees);
    for (var i=0;i<keys.length;i++){ if(mentees[keys[i]].menteeId === id) return mentees[keys[i]]; }
    return null;
  }

  function computeStreak(completed){
    var nums = Object.keys(completed).map(Number).sort(function(a,b){ return a-b; });
    if(!nums.length) return { current:0, longest:0 };
    var longest=1, run=1;
    for(var i=1;i<nums.length;i++){ if(nums[i]===nums[i-1]+1){ run++; } else { run=1; } if(run>longest) longest=run; }
    var cur=1;
    for(var j=nums.length-1;j>0;j--){ if(nums[j]===nums[j-1]+1){ cur++; } else { break; } }
    return { current:Math.min(cur, TOTAL_DAYS), longest:Math.min(longest, TOTAL_DAYS) };
  }

  function lastActivityFromRows(rows){
    var latest = null;
    Object.keys(rows || {}).forEach(function(d){
      var r = rows[d]; if(!r) return;
      var t = r.updatedAt || r.submittedAt;
      if(t && (!latest || t > latest)) latest = t;
    });
    return latest;
  }
  function localKey(d){ return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
  function keyMs(k){ var p=String(k).split("-"); return new Date(Number(p[0]),Number(p[1])-1,Number(p[2])).getTime(); }
  function localCalStats(rows){
    var set = {};
    (rows||[]).forEach(function(r){ if(r && r.submittedAt){ var d=new Date(r.submittedAt); if(!isNaN(d.getTime())) set[localKey(d)] = true; } });
    var keys = Object.keys(set).sort();
    var longest=0, run=0, prev=null;
    keys.forEach(function(k){ if(prev && (keyMs(k)-keyMs(prev))===86400000){ run++; } else { run=1; } if(run>longest) longest=run; prev=k; });
    var now = new Date(); var todayKey = localKey(now); var current=0;
    var cursor = set[todayKey] ? now : new Date(now.getTime()-86400000);
    if(set[localKey(cursor)]){ current=1; var c=new Date(cursor.getTime()-86400000); while(set[localKey(c)]){ current++; c=new Date(c.getTime()-86400000); } }
    var lastKey = keys.length ? keys[keys.length-1] : null;
    var daysSinceLast = lastKey ? Math.round((keyMs(todayKey)-keyMs(lastKey))/86400000) : null;
    return { current:Math.min(current, TOTAL_DAYS), longest:Math.min(longest, TOTAL_DAYS), lastKey:lastKey, todayKey:todayKey, broken: !!lastKey && daysSinceLast>=2 };
  }

  function formatDateTime(iso){
    if(!iso) return null;
    var d = new Date(iso); if(isNaN(d.getTime())) return null;
    try { return d.toLocaleString(undefined, { dateStyle:"medium", timeStyle:"short" }); } catch(e){ return d.toLocaleString(); }
  }

  // ---------- View routing ----------
  function show(view){
    $("authView").hidden = view !== "auth";
    $("menteeView").hidden = view !== "mentee";
    $("mentorView").hidden = view !== "mentor";
    if($("homeView")) $("homeView").hidden = view !== "home";
    if($("messagesView")) $("messagesView").hidden = view !== "messages";
    if($("blackpageView")) $("blackpageView").hidden = view !== "blackpage";
    if($("settingsView")) $("settingsView").hidden = view !== "settings";
    if($("emailView")) $("emailView").hidden = view !== "email";
    var links = document.querySelectorAll("[data-nav]");
    for(var i=0;i<links.length;i++){
      if(links[i].getAttribute("data-nav") === view) links[i].setAttribute("aria-current","page");
      else links[i].removeAttribute("aria-current");
    }
    updateAuthNav();
    if(view === "home" && session.token) renderHome();
    if(view === "messages" && session.token) loadMessages();
    if(view === "blackpage" && session.token) loadBlackPage();
    if(view === "settings" && session.token) initSettings();
    window.scrollTo({ top:0, behavior:"smooth" });
  }

  function updateAuthNav(){
    var authLinks = document.querySelectorAll(".auth-only");
    var isAuthed = !!session.token;
    for(var i=0;i<authLinks.length;i++){
      authLinks[i].classList.toggle("visible", isAuthed);
      authLinks[i].hidden = !isAuthed;
    }
    var roleLinks = document.querySelectorAll("[data-role]");
    for(var j=0;j<roleLinks.length;j++){
      var need = roleLinks[j].getAttribute("data-role");
      var show = isAuthed && session.role === need;
      roleLinks[j].classList.toggle("visible", show);
      roleLinks[j].hidden = !show;
    }
    var hideWhenAuthed = document.querySelectorAll(".auth-hide");
    for(var k=0;k<hideWhenAuthed.length;k++){
      hideWhenAuthed[k].hidden = isAuthed;
    }
    // Ebook download is for signed-in users only: park the href in
    // data-href while signed out so it is not in the DOM to copy.
    var gateEls = document.querySelectorAll("[data-auth-gate]");
    for(var g=0;g<gateEls.length;g++){
      if(!isAuthed){
        if(gateEls[g].hasAttribute("href")){
          gateEls[g].setAttribute("data-href", gateEls[g].getAttribute("href"));
          gateEls[g].removeAttribute("href");
        }
      } else if(!gateEls[g].hasAttribute("href") && gateEls[g].getAttribute("data-href")){
        gateEls[g].setAttribute("href", gateEls[g].getAttribute("data-href"));
      }
    }
  }

  function navTo(view){
    var protectedViews = ["home", "mentee", "mentor", "messages", "blackpage", "settings"];
    if(protectedViews.includes(view) && !session.token){
      show("auth"); closeMenu(); return;
    }
    if(view === "mentee"){
      if(session.role === "mentee"){ show("mentee"); }
      else if(session.token){ toast("The tracker is for mentee accounts"); show("home"); }
      else { show("auth"); setAuthTab("mentee"); setMenteeMode("login"); }
    } else if(view === "mentor"){
      if(session.role === "mentor"){ show("mentor"); }
      else if(session.token){ toast("The mentor dashboard is for mentor accounts"); show("home"); }
      else { show("auth"); setAuthTab("mentor"); }
    } else if(view === "messages"){
      show("messages");
    } else if(view === "blackpage"){
      show("blackpage");
    } else if(view === "settings"){
      show("settings");
    } else if(view === "email"){
      show("email");
    } else if(view === "auth"){
      show("auth");
    } else if(view === "home"){
      show("home");
    } else {
      show("home");
    }
    closeMenu();
  }

  function closeMenu(){
    var t = document.querySelector(".nav-toggle"), a = $("headerActions"), b = $("navBackdrop");
    if(a) a.classList.remove("is-open");
    if(b) b.classList.remove("is-open");
    document.body.classList.remove("drawer-open");
    if(t) t.setAttribute("aria-expanded","false");
  }

  // ---------- Auth ----------
  function setAuthTab(which){
    var mentee = which === "mentee";
    $("tabMentee").classList.toggle("active", mentee);
    $("tabMentor").classList.toggle("active", !mentee);
    $("menteeAuth").hidden = !mentee;
    $("mentorAuth").hidden = mentee;
  }
  function setMenteeMode(mode){
    $("menteePinLogin").hidden = mode !== "login";
    $("menteeLinkLogin").hidden = mode !== "links";
    $("menteeSignup").hidden = mode !== "signup";
  }

  function doSignup(e){
    e.preventDefault();
    $("signupErr").textContent = "";
    var pin = $("suPin").value, confirm = $("suPinConfirm").value;
    if(pin !== confirm){ $("signupErr").textContent = "PINs do not match."; return; }
    api.createMentee({ firstName:$("suName").value.trim(), email:$("suEmail").value.trim(), pin:pin, inviteToken: pendingInviteToken, startDate: pendingInviteStartDate })
      .then(function(res){
        if(!res.ok){ $("signupErr").textContent = res.error || "Could not create account."; return; }
        pendingInviteToken = null; pendingInviteStartDate = null;
        $("suEmail").readOnly = false;
        enterMentee({ token: res.token, role: "mentee", firstName: res.firstName, email: res.email });
      });
  }

  function doPinLogin(e){
    e.preventDefault();
    var isMentor = $("tabMentor").classList.contains("active");
    var errId = isMentor ? "mentorErr" : "pinLoginErr";
    $(errId).textContent = "";
    $(errId).style.color = "var(--color-accent)";
    api.loginWithPin({
      role: isMentor ? "mentor" : "mentee",
      email: $(isMentor ? "mentorEmail" : "pinLoginEmail").value.trim(),
      pin: $(isMentor ? "mentorPin" : "pinLoginPin").value,
      rememberMe: $(isMentor ? "mentorRemember" : "pinLoginRemember").checked
    }).then(function(res){
      if(!res.ok){ $(errId).style.color = "var(--color-destructive)"; $(errId).textContent = res.error || "Could not sign in."; return; }
      if(res.resetPin){ toast("Signed in with your temporary PIN \u2014 change it in Settings any time"); }
      if(res.role === "mentor") enterMentor(res); else enterMentee(res);
    });
  }

  function doForgotPin(role){
    var email = $(role === "mentor" ? "mentorEmail" : "pinLoginEmail").value.trim();
    var errId = role === "mentor" ? "mentorErr" : "pinLoginErr";
    if(!email){ $(errId).style.color = "var(--color-destructive)"; $(errId).textContent = "Enter your email above first, then tap Forgot PIN."; return; }
    api.requestPinReset({ email: email, role: role }).then(function(res){
      if(!res.ok){ $(errId).style.color = "var(--color-destructive)"; $(errId).textContent = res.error || "Could not send reset PIN."; return; }
      $(errId).style.color = "var(--color-accent)";
      $(errId).textContent = res.previewPin
        ? ("Preview: temporary PIN is " + res.previewPin + " (valid 15 minutes)")
        : (res.message || "If an account exists, a temporary PIN has been emailed (valid 15 minutes).");
    });
  }

  function doLogin(e){
    e.preventDefault();
    $("loginErr").textContent = "";
    $("loginErr").style.color = "var(--color-accent)";
    api.requestLogin({ role:"mentee", email:$("loginEmail").value.trim() })
      .then(function(res){
        if(!res.ok){ $("loginErr").style.color = "var(--color-destructive)"; $("loginErr").textContent = res.error || "Could not send link."; return; }
        $("loginErr").textContent = "Check your email for a one-time login link (expires in 15 minutes).";
        toast(res.previewLink ? ("Preview: " + res.previewLink) : "Login link sent");
      });
  }

  function doMentorLogin(e){
    e.preventDefault();
    $("mentorLinkErr").textContent = "";
    $("mentorLinkErr").style.color = "var(--color-accent)";
    api.requestLogin({ role:"mentor", email:$("mentorLinkEmail").value.trim() })
      .then(function(res){
        if(!res.ok){ $("mentorLinkErr").style.color = "var(--color-destructive)"; $("mentorLinkErr").textContent = res.error || "Could not send link."; return; }
        $("mentorLinkErr").textContent = "Check your email for a one-time login link (expires in 15 minutes).";
        toast(res.previewLink ? ("Preview: " + res.previewLink) : "Login link sent");
      });
  }

  function enterMentee(res){
    session.token = res.token; session.role = "mentee";
    session.firstName = res.firstName || ""; session.email = res.email || "";
    persistSession();
    $("whoami").textContent = res.email || "";
    show("mentee");
    updateAuthNav();
    initMentee();
  }

  function enterMentor(res){
    session.token = res.token;
    session.role = "mentor";
    session.email = (res.email || "").toLowerCase();
    session.firstName = res.firstName || res.name || "";
    persistSession();
    show("mentor");
    updateAuthNav();
    loadMenteeList();
  }

  function persistSession(){
    var data = { token: session.token, role: session.role, email: session.email || "", firstName: session.firstName || "" };
    try { localStorage.setItem(LS.auth, JSON.stringify(data)); } catch(e){}
  }
  function clearSession(){
    try { localStorage.removeItem(LS.auth); } catch(e){}
    try { sessionStorage.removeItem(LS.session); } catch(e){}
  }
  function tryResume(){
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(LS.auth) || "null"); } catch(e){ raw = null; }
    if(!raw || !raw.token){ show("auth"); return; }
    session.token = raw.token;
    session.role = raw.role;
    session.email = raw.email || "";
    session.firstName = raw.firstName || "";
    if(raw.role === "mentor"){ show("mentor"); loadMenteeList(); }
    else { show("mentee"); initMentee(); }
  }

  function signOut(){
    clearSession();
    closeMenu();
    api.signOut().then(function(){ session = { token:null, role:null, firstName:"", email:"" }; show("auth"); updateAuthNav(); setAuthTab("mentee"); setMenteeMode("login"); });
  }

  // ---------- Home view ----------
  function setHomeStat(a, aLabel, b, bLabel, c, cLabel){
    var map = [["homeStatA",a],["homeStatALabel",aLabel],["homeStatB",b],["homeStatBLabel",bLabel],["homeStatC",c],["homeStatCLabel",cLabel]];
    map.forEach(function(pair){ var el = $(pair[0]); if(el) el.textContent = pair[1]; });
  }
  function renderHome(){
    if(!session.token) return;
    var name = (session.firstName || "").trim();
    var greet = $("homeGreeting"), lede = $("homeLede");
    if(greet) greet.textContent = name ? ("Welcome back, " + name) : "Welcome back";
    var heroPrimary = $("homeHeroPrimary"), heroPrimaryLabel = $("homeHeroPrimaryLabel");
    var heroSecondary = $("homeHeroSecondary"), quickContinue = $("homeQuickContinue"), quickLabel = $("homeQuickContinueLabel");
    if(session.role === "mentor"){
      if(lede) lede.textContent = "Here is how your mentees are doing on their 40-day journey.";
      if(heroPrimary) heroPrimary.setAttribute("data-nav","mentor");
      if(heroPrimaryLabel) heroPrimaryLabel.textContent = "Open mentor dashboard";
      if(heroSecondary) heroSecondary.hidden = true;
      if(quickContinue) quickContinue.setAttribute("data-nav","mentor");
      if(quickLabel) quickLabel.textContent = "Review mentees";
      var pc = $("homeProgressCard"), mc = $("homeMentorCard");
      if(pc) pc.hidden = true; if(mc) mc.hidden = true;
      renderHomeMentor();
      return;
    }
    if(lede) lede.textContent = "Your 40-day purpose-driven journey continues.";
    if(heroPrimary) heroPrimary.setAttribute("data-nav","mentee");
    if(heroPrimaryLabel) heroPrimaryLabel.textContent = "Open my tracker";
    if(heroSecondary) heroSecondary.hidden = true;
    if(quickContinue) quickContinue.setAttribute("data-nav","mentee");
    if(quickLabel) quickLabel.textContent = "Continue reflection";
    var menteesCard = $("homeMenteesCard"); if(menteesCard) menteesCard.hidden = true;
    api.getProgress().then(function(p){
      if(!p || !p.ok){
        setHomeStat(0,"Day streak",0,"Best streak",0,"Days done");
        return;
      }
      if(p.firstName){ session.firstName = p.firstName; if(greet) greet.textContent = "Welcome back, " + p.firstName; }
      var done = p.completedCount || 0;
      setHomeStat(p.currentStreak||0,"Day streak",p.longestStreak||0,"Best streak",done,"Days done");
      renderHomeDaynav(p);
      var mentorLabel = p.mentorName || p.mentorEmail || "";
      var hmc = $("homeMentorCard"), hmi = $("homeMentorInfo");
      if(hmc && hmi){
        if(mentorLabel){ hmc.hidden = false; hmi.textContent = "Mentor: " + mentorLabel + (p.mentorEmail ? " (" + p.mentorEmail + ")" : ""); }
        else { hmc.hidden = true; }
      }
    }).catch(function(){});
  }
  function renderHomeDaynav(p){
    var nav = $("homeDaynav"); if(!nav) return;
    nav.innerHTML = "";
    var completed = (p && p.completed) || {};
    var current = (p && p.currentDay) || 1;
    for(var d=0; d<=TOTAL_DAYS; d++){
      var b = document.createElement("button");
      b.type = "button"; b.textContent = d; b.setAttribute("role","tab");
      if(completed[d]) b.classList.add("done");
      if(d === current) b.classList.add("active");
      b.setAttribute("aria-selected", d === current ? "true":"false");
      b.addEventListener("click", (function(day){ return function(){ navTo("mentee"); loadDay(day); }; })(d));
      nav.appendChild(b);
    }
    var pc = $("homeProgressCard"); if(pc) pc.hidden = false;
  }
  function renderHomeMentor(){
    setHomeStat(0,"Mentees",0,"Reflections",0,"Active");
    api.listMentees().then(function(res){
      if(!res || !res.ok){ return; }
      var mentees = res.mentees || [];
      var reflections = 0, active = 0;
      mentees.forEach(function(m){ reflections += (m.daysDone||0); if((m.currentStreak||0) > 0) active++; });
      setHomeStat(mentees.length,"Mentees",reflections,"Reflections",active,"Active");
      var info = $("homeMenteesInfo");
      if(info){
        info.innerHTML = "";
        if(!mentees.length){
          info.className = "sub";
          info.textContent = "No mentees yet. Use the mentor dashboard to invite someone.";
        } else {
          info.className = "";
          var wrap = document.createElement("div"); wrap.className = "row";
          mentees.slice(0,6).forEach(function(m){
            var pill = document.createElement("span"); pill.className = "pill" + ((m.daysDone||0)>0?" good":"");
            pill.textContent = (m.firstName||"Mentee") + " · " + (m.daysDone||0) + "/40";
            wrap.appendChild(pill);
          });
          info.appendChild(wrap);
        }
      }
      var mc = $("homeMenteesCard"); if(mc) mc.hidden = false;
    }).catch(function(){});
  }

  // ---------- Messages view ----------
  function byWhenDesc(a, b){
    var ta = a.when ? new Date(a.when).getTime() : 0;
    var tb = b.when ? new Date(b.when).getTime() : 0;
    return tb - ta;
  }
  function loadMessages(){
    if(!session.token) return;
    var list = $("messagesList"); if(!list) return;
    var sub = $("messagesSub");
    if(sub) sub.textContent = session.role === "mentor"
      ? "Recent mentee activity and submissions across your mentees."
      : "Mentor comments on your reflections and journey updates.";
    list.innerHTML = '<div class="msg-empty">Loading messages\u2026</div>';
    if(session.role === "mentor") loadMentorMessages(); else loadMenteeMessages();
  }
  function loadMenteeMessages(){
    api.getProgress().then(function(p){
      if(!p || !p.ok){
        renderMessagesList([{ type:"system", title:"Could not load messages", body:(p && p.error) || "Please try again.", when:null }]);
        return;
      }
      var msgs = [];
      msgs.push({ type:"system", title:"Welcome to the 40-day journey", body:"Read each day's passage, reflect, and share your step for tomorrow. Your mentor's comments will appear here.", when:null });
      if(p.streakBroken){
        msgs.push({ type:"alert", title:"Your streak was reset", body:"You missed a day, so your " + (p.calendarStreak||0) + "-day streak was reset. Restart your journey to begin again.", when:p.lastSubmitDate });
      } else if(p.submittedToday){
        msgs.push({ type:"good", title:"You're on track", body:"You have completed today's reflection. Keep the streak going!", when:null });
      } else {
        msgs.push({ type:"info", title:"Today's reflection is waiting", body:"Complete today's reading and reflection to keep your streak alive.", when:null });
      }
      var days = Object.keys(p.completed || {}).map(Number).sort(function(a,b){ return a-b; });
      api.getMessages().then(function(mres){
        if(mres && mres.ok && mres.messages){
          mres.messages.forEach(function(m){
            msgs.push({ type:"mentor", title:"Message from mentor", body:m.body, when:m.createdAt });
          });
        }
        return Promise.all(days.map(function(d){ return api.getDay(d); }));
      }).then(function(results){
        results.forEach(function(r){
          if(r && r.ok && r.comments && r.comments.length){
            r.comments.forEach(function(c){
              msgs.push({ type:"mentor", title:"Mentor comment \u00b7 Day " + r.day, body:c.comment, when:c.createdAt });
            });
          }
        });
        msgs.sort(byWhenDesc);
        renderMessagesList(msgs);
      }).catch(function(){ msgs.sort(byWhenDesc); renderMessagesList(msgs); });
    }).catch(function(){
      renderMessagesList([{ type:"system", title:"Could not load messages", body:"Please try again.", when:null }]);
    });
  }
  function loadMentorMessages(){
    api.listMentees().then(function(res){
      if(!res || !res.ok){
        renderMessagesList([{ type:"system", title:"Could not load messages", body:(res && res.error) || "Please try again.", when:null }]);
        return;
      }
      var mentees = res.mentees || [];
      var msgs = [];
      msgs.push({ type:"system", title:"Mentor activity", body:"You will see mentee submissions and progress here. Open a mentee in the dashboard to review reflections and add comments.", when:null });
      mentees.forEach(function(m){
        msgs.push({
          type: (m.daysDone||0) > 0 ? "good" : "info",
          title: (m.firstName || "A mentee") + " \u00b7 " + (m.daysDone||0) + "/40 days",
          body: "Current streak " + (m.currentStreak||0) + " \u00b7 Best " + (m.longestStreak||0) + (m.lastAccessAt ? (" \u00b7 Last active " + formatDateTime(m.lastAccessAt)) : " \u00b7 Never signed in"),
          when: m.lastAccessAt || null
        });
      });
      Promise.all([api.getMentorActivity()]).then(function(results){
        var act = results[0];
        if(act && act.ok && act.activity){
          act.activity.forEach(function(a){
            if(a.submittedAt || a.updatedAt){
              msgs.push({ type:"submission", title: (a.firstName || "A mentee") + " submitted Day " + a.day, body: a.stepTomorrow ? ("Step for tomorrow: " + a.stepTomorrow) : "Reflection submitted.", when: a.updatedAt || a.submittedAt });
            }
          });
        }
        msgs.sort(byWhenDesc);
        renderMessagesList(msgs.slice(0, 30));
      }).catch(function(){ msgs.sort(byWhenDesc); renderMessagesList(msgs.slice(0,30)); });
    }).catch(function(){
      renderMessagesList([{ type:"system", title:"Could not load messages", body:"Please try again.", when:null }]);
    });
  }
  function renderMessagesList(msgs){
    var list = $("messagesList"); if(!list) return;
    list.innerHTML = "";
    if(!msgs || !msgs.length){
      var e = document.createElement("div"); e.className = "msg-empty";
      e.textContent = "No messages yet. Check back after your next reflection.";
      list.appendChild(e); return;
    }
    msgs.forEach(function(m){
      var item = document.createElement("div"); item.className = "msg-item msg-" + (m.type || "info");
      var head = document.createElement("div"); head.className = "msg-head";
      var title = document.createElement("span"); title.className = "msg-title"; title.textContent = m.title || "";
      head.appendChild(title);
      if(m.when){ var when = document.createElement("span"); when.className = "msg-when"; when.textContent = formatDateTime(m.when) || ""; head.appendChild(when); }
      var body = document.createElement("div"); body.className = "msg-body"; body.textContent = m.body || "";
      item.appendChild(head); item.appendChild(body); list.appendChild(item);
    });
  }

  // ---------- Draft autosave ----------
  function draftMap(){ return readJSON(LS.draft, {}) || {}; }
  function draftUserMap(){
    var map = draftMap();
    var key = (session.email || "anon").toLowerCase();
    if(!map[key]) map[key] = {};
    return { key: key, days: map[key], root: map };
  }
  function saveDraft(){
    if(!session.token || session.role !== "mentee" || mstate.readOnly) return;
    var d = draftUserMap();
    d.days[mstate.day] = {
      whatIsGodSaying: $("whatIsGodSaying").value,
      howToApply: $("howToApply").value,
      stepTomorrow: $("stepTomorrow").value,
      otherReflections: $("otherReflections").value,
      savedAt: new Date().toISOString()
    };
    d.root[d.key] = d.days;
    writeJSON(LS.draft, d.root);
  }
  function clearDraft(){
    var d = draftUserMap();
    if(!d.days[mstate.day]) return;
    delete d.days[mstate.day];
    d.root[d.key] = d.days;
    writeJSON(LS.draft, d.root);
  }
  function clearAllDrafts(){
    var d = draftUserMap();
    d.root[d.key] = {};
    writeJSON(LS.draft, d.root);
  }
  function restoreDraft(data){
    var d = draftUserMap(); var dr = d.days[mstate.day];
    if(!dr) return data;
    var hasAny = ["whatIsGodSaying","howToApply","stepTomorrow","otherReflections"].some(function(k){ return dr[k] && String(dr[k]).trim(); });
    if(!hasAny) return data;
    var merged = Object.assign({}, data);
    ["whatIsGodSaying","howToApply","stepTomorrow","otherReflections"].forEach(function(k){ if(dr[k]) merged[k] = dr[k]; });
    return merged;
  }

  // ---------- Mentee tracker ----------
  var mstate = { day:1, completed:{}, currentStreak:0, longestStreak:0, lastSaved:null, currentDay:1, restarted:false, readOnly:false, approvedBackdates:[], awaitingApproval:[], status:"active", certificateUrl:null, beyondSuccessEnrolled:false };

  function renderRing(){
    var done = Math.min(Object.keys(mstate.completed).length, TOTAL_DAYS);
    var circumference = 226.2;
    $("ringFill").style.strokeDashoffset = String(circumference * (1 - done/TOTAL_DAYS));
    $("ringText").innerHTML = done + "/" + TOTAL_DAYS + "<small>days</small>";
    renderStats(done);
  }
  function renderStats(done){
    if(typeof done !== "number") done = Math.min(Object.keys(mstate.completed).length, TOTAL_DAYS);
    var s = computeStreak(mstate.completed);
    mstate.currentStreak = s.current; mstate.longestStreak = s.longest;
    $("statStreak").textContent = s.current;
    $("statBest").textContent = s.longest;
    $("statDone").textContent = done;
  }
  function renderLastSaved(){
    var txt = formatDateTime(mstate.lastSaved);
    $("lastSavedText").textContent = txt ? ("Last saved " + txt) : "Not saved yet";
  }
  function updateGreeting(){
    var name = (session.firstName || "").trim();
    $("greeting").textContent = "Dear " + (name || "Friend") + ",";
  }
  function firstIncomplete(completed){
    for(var i=0;i<=TOTAL_DAYS;i++){ if(!completed[i]) return i; }
    return TOTAL_DAYS;
  }
  function renderDaynav(){
    var nav = $("daynav"); if(!nav) return; nav.innerHTML = "";
    var current = mstate.currentDay || 0;
    var completed = mstate.completed || {};
    var approved = {}; (mstate.approvedBackdates||[]).forEach(function(d){ approved[d]=true; });
    var awaiting = {}; (mstate.awaitingApproval||[]).forEach(function(d){ awaiting[d]=true; });
    for(let d=0; d<=TOTAL_DAYS; d++){
      var b = document.createElement("button");
      b.type = "button"; b.textContent = d; b.setAttribute("role","tab");
      b.setAttribute("title", completed[d] ? (awaiting[d] ? "Submitted \u2014 awaiting mentor approval" : "Completed \u2014 view only") : (d === current ? "Today  –  fill now" : (d < current ? "Backdate  –  needs mentor approval" : "Not yet available")));
      if(completed[d]) b.classList.add("done");
      else if(d === current) b.classList.add("current");
      else if(d < current && !approved[d]) b.classList.add("locked");
      else if(d < current && approved[d]) b.classList.add("approved");
      else if(d > current) b.classList.add("locked");
      if(awaiting[d]) b.classList.add("awaiting");
      if(d === mstate.day) b.classList.add("active");
      b.setAttribute("aria-selected", d === mstate.day ? "true":"false");
      b.addEventListener("click", (function(day){
        return function(){
          if(completed[day] || day === current || approved[day]){ loadDay(day); return; }
          if(day < current){ toast("Day " + day + " needs mentor approval."); return; }
          toast("Day " + day + " is not available yet."); 
        };
      })(d));
      nav.appendChild(b);
    }
  }
  function renderBlackPage(){
    var list = $("bpList"); if(!list) return; list.innerHTML = "";
    if(!mstate.posts || !mstate.posts.length){
      var e = document.createElement("div"); e.className = "bp-empty";
      e.textContent = "No shared steps yet. Steps shared by the community will appear here.";
      list.appendChild(e); return;
    }
    mstate.posts.forEach(function(p){
      var c = document.createElement("div"); c.className = "bp-card";
      var meta = document.createElement("div"); meta.className = "meta";
      var who = document.createElement("span"); who.className = "who"; who.textContent = p.firstName || "A traveler";
      var when = document.createElement("span"); when.textContent = "Day " + (p.day||"?");
      meta.appendChild(who); meta.appendChild(when);
      var q = document.createElement("blockquote"); q.textContent = p.thirdQuestion || "";
      c.appendChild(meta); c.appendChild(q); list.appendChild(c);
    });
  }
  function loadBlackPage(){
    if(!session.token) return;
    api.getBlackPage().then(function(posts){
      mstate.posts = posts || [];
      renderBlackPage();
    }).catch(function(){
      mstate.posts = mstate.posts || [];
      renderBlackPage();
    });
  }
  function commentBubble(c, label){
    var d = document.createElement("div"); d.className = "mc";
    var meta = document.createElement("div"); meta.className = "meta";
    meta.textContent = label + " \u00b7 " + (formatDateTime(c.createdAt) || "");
    var body = document.createElement("div"); body.textContent = c.comment;
    d.appendChild(meta); d.appendChild(body);
    return d;
  }
  function buildReplyBox(day, onDone){
    var wrap = document.createElement("div"); wrap.className = "add-comment";
    var ta = document.createElement("textarea"); ta.placeholder = "Reply to your mentor\u2026";
    var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn btn-primary btn-sm"; btn.textContent = "Send reply";
    btn.addEventListener("click", function(){
      var val = ta.value.trim(); if(!val){ toast("Write a reply first"); return; }
      btn.disabled = true;
      api.addMenteeComment({ day: day, comment: val }).then(function(res){
        if(!res || !res.ok){ toast((res && res.error) || "Could not send reply"); btn.disabled = false; return; }
        toast("Reply sent");
        if(onDone) onDone();
      }).catch(function(){ btn.disabled = false; toast("Could not send reply"); });
    });
    wrap.appendChild(ta); wrap.appendChild(btn);
    return wrap;
  }
  function renderMentorComments(comments){
    var box = $("mentorComments"), list = $("mentorCommentsList");
    list.innerHTML = "";
    if(!comments || !comments.length){ box.hidden = true; return; }
    box.hidden = false;
    comments.forEach(function(c){
      list.appendChild(commentBubble(c, c.author === "mentee" ? "You" : "Mentor"));
    });
    list.appendChild(buildReplyBox(mstate.day, function(){ loadDay(mstate.day); }));
  }
  function fillForm(data){
    var hasResponse = !!(data && data.hasResponse);
    mstate.readOnly = hasResponse || mstate.status === "completed" || mstate.status === "delisted";
    $("formTitle").textContent = "Day " + mstate.day + " \u2014 Your reflection";
    mstate.lastSaved = (data && (data.submittedAt || data.updatedAt)) || null;
    renderLastSaved();
    if(hasResponse){
      $("reflectionForm").hidden = true;
      renderDaySummary(data);
    } else {
      $("daySummary").hidden = true;
      var an0 = $("awaitApprovalNote"); if(an0) an0.hidden = true;
      $("reflectionForm").hidden = false;
      var restored = false;
      var dm = draftUserMap();
      if(dm.days[mstate.day]) restored = true;
      data = restoreDraft(data);
      $("whatIsGodSaying").value = (data && data.whatIsGodSaying) || "";
      $("howToApply").value = (data && data.howToApply) || "";
      $("stepTomorrow").value = (data && data.stepTomorrow) || "";
      $("otherReflections").value = (data && data.otherReflections) || "";
      if(restored){ toast("Draft restored"); saveDraft(); }
      renderMentorComments(data && data.comments);
    }
  }
  function renderDaySummary(data){
    var body = $("dsBody");
    body.innerHTML = "";
    function ans(k, v){
      if(!v) return;
      var a = document.createElement("div"); a.className = "ds-ans";
      var kk = document.createElement("h2"); kk.className = "k"; kk.textContent = k;
      var vv = document.createElement("div"); vv.className = "v"; vv.textContent = v;
      a.appendChild(kk); a.appendChild(vv); body.appendChild(a);
    }
    ans("What is God saying to me through this?", data && data.whatIsGodSaying);
    ans("How can I apply this truth today?", data && data.howToApply);
    ans("Step for tomorrow", data && data.stepTomorrow);
    ans("Other reflections", data && data.otherReflections);
    var cs = (data && data.comments) || [];
    if(cs.length){
      var box = document.createElement("div"); box.className = "ds-comments";
      cs.forEach(function(c){
        box.appendChild(commentBubble(c, c.author === "mentee" ? "You" : "Mentor"));
      });
      box.appendChild(buildReplyBox(data.day, function(){ loadDay(mstate.day); }));
      body.appendChild(box);
    }
    $("dsTitle").textContent = "Day " + mstate.day + " \u2014 completed";
    body.hidden = true;
    $("dsToggle").setAttribute("aria-expanded","false");
    var awaiting = (mstate.awaitingApproval||[]).indexOf(mstate.day) >= 0;
    var note = $("awaitApprovalNote"); if(note) note.hidden = !awaiting;
    if(awaiting){ $("dsTitle").textContent = "Day " + mstate.day + " \u2014 awaiting approval"; }
    $("daySummary").hidden = false;
  }
  function collect(){
    return {
      day: mstate.day,
      whatIsGodSaying: $("whatIsGodSaying").value,
      howToApply: $("howToApply").value,
      stepTomorrow: $("stepTomorrow").value,
      otherReflections: $("otherReflections").value
    };
  }
  function loadDay(day){
    mstate.day = Math.max(0, Math.min(TOTAL_DAYS, day));
    renderDaynav();
    api.getDay(mstate.day).then(function(res){
      if(!res.ok){ toast(res.error || "Could not load day"); return; }
      var data = res.response ? Object.assign({ comments: res.comments, hasResponse: true }, res.response) : { comments: res.comments, hasResponse: false };
      fillForm(data);
    });
  }
  function firstOpenDayFromState(){
    var completed = mstate.completed || {};
    var limit = Math.min(mstate.currentDay || 0, TOTAL_DAYS);
    for(var d=0; d<=limit; d++){ if(!completed[d]) return d; }
    return limit;
  }
  function updateHomeStatsFromState(){
    if(!$("homeStatA")) return;
    var done = Math.min(Object.keys(mstate.completed).length, TOTAL_DAYS);
    var s = computeStreak(mstate.completed);
    setHomeStat(s.current,"Day streak",s.longest,"Best streak",done,"Days done");
  }
  function save(){
    var payload = collect();
    var day = parseInt(payload.day, 10);
    var current = mstate.currentDay || 0;
    if(mstate.readOnly){ toast("Day " + mstate.day + " is completed and locked."); return; }
    if (day < 0 || day > TOTAL_DAYS){ toast("Invalid day."); $("saveBtn").disabled = false; return; }
    if (day > current){ toast("You can only fill today's day (" + current + ")."); $("saveBtn").disabled = false; return; }
    if (day < current){
      var allowed = false; (mstate.approvedBackdates||[]).forEach(function(d){ if(d===day) allowed=true; });
      if(!allowed){ toast("Filling day " + day + " needs mentor approval."); $("saveBtn").disabled = false; return; }
    }
    $("saveBtn").disabled = true;
    api.saveDay(payload).then(function(res){
      if(!res || !res.ok){ toast((res && res.error) || "Could not save"); $("saveBtn").disabled = false; return; }
      clearDraft();
      mstate.completed[payload.day] = true;
      if(day < current){ mstate.approvedBackdates = (mstate.approvedBackdates||[]).filter(function(d){ return d!==day; }); }
      var finish = function(){
        mstate.lastSaved = res.updatedAt || new Date().toISOString();
        renderRing(); renderDaynav(); renderLastSaved(); updateHomeStatsFromState();
        var next = firstOpenDayFromState();
        if(next > payload.day && !mstate.completed[next]){
          toast("Day " + payload.day + " saved \u2014 moving to Day " + next);
          loadDay(next);
        } else {
          toast("Day " + payload.day + " saved" + (day >= current ? " \u2014 the next day unlocks tomorrow" : ""));
          loadDay(payload.day);
        }
      };
      api.getProgress().then(function(p2){
        if(p2.ok){
          mstate.completed = p2.completed || {};
          mstate.currentDay = p2.currentDay || 0;
          mstate.approvedBackdates = p2.approvedBackdates || [];
          mstate.awaitingApproval = p2.awaitingApproval || [];
          if(p2.streakBroken && !mstate.restarted){
            var fp = $("fillPrevBtn"); var prevDay = Math.max(0, (p2.currentDay || 0) - 1);
            if(!mstate.completed[prevDay] && (mstate.approvedBackdates||[]).indexOf(prevDay) >= 0){
              fp.hidden = false; fp.setAttribute("data-day", prevDay);
            } else { fp.hidden = true; }
          }
        }
        finish();
      }).catch(finish);
    }).catch(function(){ toast("Could not save. Please try again."); })
      .then(function(){ $("saveBtn").disabled = false; });
  }
  function share(){
    var text = $("stepTomorrow").value.trim();
    if(!text){ toast("Write your third answer first"); $("stepTomorrow").focus(); return; }
    $("shareBtn").disabled = true;
    api.share({ day: mstate.day, thirdQuestion: text }).then(function(res){
      if(!res.ok){ toast(res.error || "Could not share"); return; }
      toast("Shared to the Black Page");
      return api.getBlackPage();
    }).then(function(posts){ mstate.posts = posts || []; renderBlackPage(); })
      .catch(function(){ toast("Could not share. Please try again."); })
      .then(function(){ $("shareBtn").disabled = false; });
  }

  function initMentee(){
    updateGreeting();
    renderDaynav(); renderRing();
    Promise.all([ api.getProgress(), api.getBlackPage() ]).then(function(res){
      var p = res[0], posts = res[1];
      if(!p.ok){
        if(/session/i.test(p.error || "")){ clearSession(); show("auth"); return; }
        toast(p.error || "Could not load progress");
        loadDay(1);
        return;
      }
      mstate.completed = p.completed || {};
      mstate.currentDay = p.currentDay || 0;
      mstate.approvedBackdates = p.approvedBackdates || [];
      mstate.awaitingApproval = p.awaitingApproval || [];
      mstate.status = p.status || "active";
      mstate.certificateUrl = p.certificateUrl || null;
      mstate.beyondSuccessEnrolled = !!p.beyondSuccessEnrolled;
      mstate.posts = posts || [];
      if(p.firstName) session.firstName = p.firstName;
      updateGreeting(); renderBlackPage();
      var mentorChip = $("mentorChip");
      if(mentorChip){
        var mentorLabel = p.mentorName || p.mentorEmail || "";
        if(mentorLabel){ mentorChip.textContent = "Mentor: " + mentorLabel; mentorChip.hidden = false; }
        else { mentorChip.hidden = true; }
      }
      if(mstate.status === "completed"){
        mstate.readOnly = true;
        $("haltTitle").textContent = "Journey complete";
        $("restartBtn").textContent = "View my journey";
        $("haltMsg").textContent = "Congratulations! You have finished your 40-day journey. You completed "
          + (p.completedCount || 0) + " of 40 days with a longest streak of " + (p.bestCalendarStreak || p.longestStreak || 0)
          + " days. All your reflections have been archived and remain viewable \u2014 the form is now read-only.";
        var certBtn = $("certificateBtn");
        if(certBtn){
          certBtn.hidden = !mstate.certificateUrl;
          if(mstate.certificateUrl) certBtn.setAttribute("data-url", mstate.certificateUrl);
        }
        var bsBtn = $("beyondSuccessBtn");
        if(bsBtn){
          bsBtn.hidden = false;
          bsBtn.textContent = mstate.beyondSuccessEnrolled ? "Beyond Success \u2014 interest recorded" : "Join Beyond Success";
          bsBtn.disabled = !!mstate.beyondSuccessEnrolled;
        }
        $("haltModal").hidden = false;
      } else if(p.streakBroken && !mstate.restarted){
        $("certificateBtn").hidden = true;
        $("beyondSuccessBtn").hidden = true;
        var when = p.lastSubmitDate || "your last visit";
        $("haltMsg").textContent = "Your last reflection was on " + when + ". You missed a day, so your "
          + (p.calendarStreak || 0) + "-day streak was reset. You can either restart the journey, or ask your mentor to approve backdating the previous day (" 
          + (p.currentDay - 1) + ") and fill it here to cover the broken streak.";
        $("haltModal").hidden = false;
        var fp = $("fillPrevBtn"); var prevDay = Math.max(0, (p.currentDay || 0) - 1);
        if(!mstate.completed[prevDay] && (mstate.approvedBackdates||[]).indexOf(prevDay) >= 0){
          fp.hidden = false; fp.setAttribute("data-day", prevDay);
        } else {
          fp.hidden = true;
        }
      }
      loadDay(firstOpenDayFromState());
    }).catch(function(){ loadDay(1); });
  }

  // ---------- Mentor dashboard ----------
  var mentorState = { mentees: [], selectedId: null };

  function loadMenteeList(){
    $("mentorList").hidden = false; $("mentorDetail").hidden = true;
    api.listMentees().then(function(res){
      if(!res || !res.ok){
        if(res && /session/i.test(res.error || "")){ clearSession(); show("auth"); return; }
        toast((res && res.error) || "Could not load mentees"); return;
      }
      mentorState.mentees = res.mentees || [];
      renderMenteeGrid();
    }).catch(function(err){
      toast((err && err.message) || "Could not load mentees. Please try again.");
    });
  }
  function makeMenteeCard(m){
    var card = document.createElement("div");
    card.className = "mentee-card"; card.setAttribute("role","button"); card.setAttribute("tabindex","0");
    var h = document.createElement("h3"); h.textContent = m.firstName || "Mentee";
    var em = document.createElement("div"); em.className = "email"; em.textContent = m.email || "";
    var row = document.createElement("div"); row.className = "row";
    function pill(txt, good){ var s = document.createElement("span"); s.className = "pill" + (good?" good":""); s.textContent = txt; return s; }
    row.appendChild(pill(m.daysDone + "/40 days", m.daysDone>0));
    row.appendChild(pill("Streak " + (m.currentStreak||0), (m.currentStreak||0)>0));
    row.appendChild(pill("Best " + (m.longestStreak||0), false));
    if((m.allTimeBestStreak||0) > (m.longestStreak||0)){
      row.appendChild(pill("Best ever " + m.allTimeBestStreak, false));
    }
    row.appendChild(pill(m.submittedToday ? "Submitted today" : "Not submitted today", !!m.submittedToday));
    if(m.status === "completed"){ row.appendChild(pill("Completed", true)); }
    if(m.status === "delisted"){ row.appendChild(pill("Delisted", false)); }
    var actions = document.createElement("div"); actions.className = "mentee-actions";
    var open = document.createElement("button"); open.type = "button"; open.className = "btn btn-primary btn-sm"; open.textContent = "Open";
    open.addEventListener("click", function(ev){ ev.stopPropagation(); openMentee(m.menteeId); });
    actions.appendChild(open);
    if(m.status === "completed"){
      var resend = document.createElement("button"); resend.type = "button"; resend.className = "btn btn-ghost btn-sm"; resend.textContent = "Resend certificate";
      resend.addEventListener("click", function(ev){
        ev.stopPropagation();
        resend.disabled = true; resend.textContent = "Sending...";
        api.resendCompletionEmails(m.menteeId).then(function(r){
          if(r && r.ok){ toast("Certificate emails queued for " + (m.firstName || "mentee")); }
          else { toast((r && r.error) || "Could not resend"); }
          resend.disabled = false; resend.textContent = "Resend certificate";
        }).catch(function(){ toast("Could not resend"); resend.disabled = false; resend.textContent = "Resend certificate"; });
      });
      actions.appendChild(resend);
    }
    if(m.status === "active" && !m.submittedToday){
      var remind = document.createElement("button"); remind.type = "button"; remind.className = "btn btn-ghost btn-sm"; remind.textContent = "Send reminder";
      remind.addEventListener("click", function(ev){
        ev.stopPropagation();
        remind.disabled = true; remind.textContent = "Sending...";
        api.sendManualReminder({ menteeId: m.menteeId }).then(function(r){
          if(r && r.ok){ toast("Reminder sent to " + (m.firstName || "mentee")); }
          else { toast((r && r.error) || "Could not send reminder"); }
          remind.disabled = false; remind.textContent = "Send reminder";
        }).catch(function(){ toast("Could not send reminder"); remind.disabled = false; remind.textContent = "Send reminder"; });
      });
      actions.appendChild(remind);
    }
    if(m.status === "active"){
      var delist = document.createElement("button"); delist.type = "button"; delist.className = "btn btn-danger btn-sm"; delist.textContent = "Delist";
      delist.addEventListener("click", function(ev){
        ev.stopPropagation();
        var pin = window.prompt("Delisting " + (m.firstName || "this mentee") + " archives their journey and blocks their login. Enter YOUR mentor PIN to confirm:");
        if(pin === null) return;
        if(!pin){ toast("Mentor PIN required to delist."); return; }
        delist.disabled = true; delist.textContent = "Delisting...";
        api.delistMentee({ menteeId: m.menteeId, pin: pin }).then(function(r){
          if(r && r.ok){ toast((m.firstName || "Mentee") + " delisted \u2014 journey archived."); loadMenteeList(); }
          else { toast((r && r.error) || "Could not delist"); delist.disabled = false; delist.textContent = "Delist"; }
        }).catch(function(){ toast("Could not delist"); delist.disabled = false; delist.textContent = "Delist"; });
      });
      actions.appendChild(delist);
    }
    card.appendChild(h); card.appendChild(em); card.appendChild(row); card.appendChild(actions);
    card.addEventListener("click", function(){ openMentee(m.menteeId); });
    card.addEventListener("keydown", function(ev){ if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); openMentee(m.menteeId); } });
    return card;
  }
  function renderMenteeGrid(){
    var grid = $("menteeGrid"); grid.innerHTML = "";
    if(!mentorState.mentees.length){
      var e = document.createElement("div"); e.className = "bp-empty";
      e.style.background = "var(--color-muted)"; e.style.color = "var(--color-muted-foreground)";
      e.style.borderColor = "var(--color-border)";
      e.textContent = "No mentees yet. Use \u201cInvite mentee\u201d or share the signup link to begin.";
      grid.appendChild(e); return;
    }
    var active = mentorState.mentees.filter(function(m){ return !m.status || m.status === "active"; });
    var completed = mentorState.mentees.filter(function(m){ return m.status === "completed"; });
    var uncompleted = mentorState.mentees.filter(function(m){ return m.status && m.status !== "active" && m.status !== "completed"; });
    active.forEach(function(m){ grid.appendChild(makeMenteeCard(m)); });
    if(!active.length && (completed.length || uncompleted.length)){
      var none = document.createElement("div"); none.className = "bp-empty";
      none.style.background = "var(--color-muted)"; none.style.color = "var(--color-muted-foreground)";
      none.style.borderColor = "var(--color-border)";
      none.textContent = "No active mentees. Invite a mentee or reopen an archived one below.";
      grid.appendChild(none);
    }
    function archivedSection(title, rows){
      if(!rows.length) return;
      var sec = document.createElement("div"); sec.className = "archived-section";
      var toggle = document.createElement("button");
      toggle.type = "button"; toggle.className = "btn btn-ghost archived-toggle";
      toggle.setAttribute("aria-expanded", "false");
      toggle.textContent = title + " (" + rows.length + ")";
      var list = document.createElement("div"); list.className = "archived-list"; list.hidden = true;
      toggle.addEventListener("click", function(){
        list.hidden = !list.hidden;
        toggle.setAttribute("aria-expanded", list.hidden ? "false" : "true");
      });
      rows.forEach(function(m){ list.appendChild(makeMenteeCard(m)); });
      sec.appendChild(toggle); sec.appendChild(list);
      grid.appendChild(sec);
    }
    archivedSection("Completed", completed);
    archivedSection("Uncompleted", uncompleted);
  }
  function openMentee(id){
    mentorState.selectedId = id;
    api.getMenteeRecord(id).then(function(res){
      if(!res.ok){ toast(res.error || "Could not load record"); return; }
      $("mentorList").hidden = true; $("mentorDetail").hidden = false;
      renderMentorDetail(res);
      window.scrollTo({ top:0, behavior:"smooth" });
    });
  }
  function renderPastAttempts(res){
    var box = $("mdPastAttempts"); if(!box) return;
    box.innerHTML = "";
    var attempts = res.pastAttempts || [];
    if(!attempts.length){ box.hidden = true; return; }
    box.hidden = false;
    var title = document.createElement("h3"); title.textContent = "Past attempts";
    box.appendChild(title);
    attempts.slice().reverse().forEach(function(attempt){
      var card = document.createElement("div"); card.className = "card"; card.style.marginBottom = "var(--space-md)";
      var toggle = document.createElement("button"); toggle.type = "button";
      toggle.className = "btn btn-ghost"; toggle.style.width = "100%";
      toggle.setAttribute("aria-expanded", "false");
      var dates = [attempt.firstSubmitted, attempt.lastSubmitted].filter(Boolean).join(" \u2192 ");
      toggle.textContent = "Attempt " + attempt.attempt + " \u00b7 " + attempt.daysDone + " days \u00b7 best streak " + attempt.bestStreak + (dates ? " \u00b7 " + dates : "");
      var body = document.createElement("div"); body.hidden = true; body.style.marginTop = "var(--space-md)";
      (attempt.responses||[]).forEach(function(r){
        var day = document.createElement("div"); day.className = "day-record";
        var h = document.createElement("h3");
        h.textContent = "Day " + r.day + " \u00b7 " + (formatDateTime(r.submittedAt) || "\u2014");
        day.appendChild(h);
        [["What is God saying", r.q1], ["How to apply", r.q2], ["Step for tomorrow", r.q3], ["Other reflections", r.otherReflections], ["Remarks", r.remarks]].forEach(function(pair){
          if(!pair[1]) return;
          var p = document.createElement("p"); p.className = "sub";
          var strong = document.createElement("strong"); strong.textContent = pair[0] + ": ";
          p.appendChild(strong); p.appendChild(document.createTextNode(pair[1]));
          day.appendChild(p);
        });
        body.appendChild(day);
      });
      toggle.addEventListener("click", function(){
        body.hidden = !body.hidden;
        toggle.setAttribute("aria-expanded", body.hidden ? "false" : "true");
      });
      card.appendChild(toggle); card.appendChild(body);
      box.appendChild(card);
    });
  }
  function countWords(str){ return (str||"").trim().split(/\s+/).filter(Boolean).length; }
  function renderGrid(container, responses, startDate){
    if(!container) return;
    container.innerHTML = "";
    var note = $("mdDateNote");
    var wordCounts = {};
    (responses||[]).forEach(function(r){
      if(r && r.submittedAt){
        var d = new Date(r.submittedAt);
        if(!isNaN(d.getTime())){
          var k = localKey(d);
          var content = [r.whatIsGodSaying, r.howToApply, r.stepTomorrow, r.otherReflections].filter(Boolean).join(" ");
          wordCounts[k] = (wordCounts[k] || 0) + countWords(content);
        }
      }
    });
    var today = new Date(); today.setHours(0,0,0,0);
    var start = parseDateOnlyLocal(startDate) || new Date(today.getTime() - 40*86400000);
    start.setHours(0,0,0,0);
    var todayKey = localKey(today);
    var dowLabels = ["S","M","T","W","T","F","S"];
    for(var d=0; d<7; d++){
      var dow = document.createElement("div"); dow.className = "grid-dow"; dow.textContent = dowLabels[d];
      container.appendChild(dow);
    }
    var firstDow = start.getDay();
    for(var e=0; e<firstDow; e++){
      var empty = document.createElement("div"); empty.className = "grid-cell empty";
      container.appendChild(empty);
    }
    var fmt = function(dt){ return dt.toLocaleDateString(undefined, {weekday:"short", year:"numeric", month:"short", day:"numeric"}); };
    var endDate = new Date(start.getTime() + 40*86400000);
    if(note){ note.innerHTML = "Start (Day 0): <strong>" + fmt(start) + "</strong> &nbsp;\u00b7&nbsp; Expected end (Day 40): <strong>" + fmt(endDate) + "</strong>"; }
    for(let i=0; i<=40; i++){
      var dayDate = new Date(start.getTime() + i*86400000);
      var key = localKey(dayDate);
      var words = wordCounts[key] || 0;
      var isToday = key === todayKey;
      var isFuture = dayDate > today;
      var lvl = words === 0 ? 0 : (words <= 25 ? 1 : (words <= 50 ? 2 : (words <= 100 ? 3 : (words <= 200 ? 4 : 5))));
      var cell = document.createElement("div");
      cell.className = "grid-cell lvl-" + lvl + (isToday ? " today" : "") + (isFuture ? " future" : "");
      var num = document.createElement("div"); num.className = "grid-cell-num"; num.textContent = i;
      cell.appendChild(num);
      cell.setAttribute("title", "Day " + i + " \u00b7 " + key + " \u00b7 " + words + " words");
      if(words > 0 && !isFuture){
        cell.classList.add("clickable");
        cell.setAttribute("role", "button");
        cell.setAttribute("tabindex", "0");
        var open = function(){
          var card = document.querySelector('#mdRecords .day-record[data-day="' + i + '"]');
          if(!card){ toast("No submission for Day " + i); return; }
          card.classList.remove("collapsed");
          try { card.scrollIntoView({ behavior:"smooth", block:"center" }); } catch(e){ card.scrollIntoView(); }
          card.classList.remove("flash");
          void card.offsetWidth;
          card.classList.add("flash");
        };
        cell.addEventListener("click", open);
        cell.addEventListener("keydown", function(ev){ if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); open(); } });
      }
      container.appendChild(cell);
    }
  }
  function renderMentorDetail(res){
    var m = res.mentee || {};
    $("mdName").textContent = m.firstName || "Mentee";
    var resendBtn = $("resendCertificateBtn");
    if(resendBtn) resendBtn.hidden = m.status !== "completed";
    var sd = m.StartDate ? new Date(m.StartDate).toISOString().slice(0,10) : null;
    $("mdMeta").textContent = [m.email, sd ? ("Start " + sd) : "", m.lastAccessAt ? ("Last active " + formatDateTime(m.lastAccessAt)) : "Never signed in"].filter(Boolean).join(" \u00b7 ");
    $("setStartDate").value = sd || "";
    var p = res.progress || {};
    var stats = $("mdStats"); stats.innerHTML = "";
    [["Days done", (p.completedCount||0)], ["Day streak", (p.currentStreak||0)], ["Best streak", (p.longestStreak||0)], ["Best ever", (res.allTimeBestStreak||p.longestStreak||0)]].forEach(function(pair){
      var d = document.createElement("div"); d.className = "stat";
      var n = document.createElement("span"); n.className = "n"; n.textContent = pair[1];
      var l = document.createElement("span"); l.className = "l"; l.textContent = pair[0];
      d.appendChild(n); d.appendChild(l); stats.appendChild(d);
    });

    renderGrid($("mdGrid"), res.responses || [], m.startDate || m.StartDate);

    var currentDay = p.currentDay || 0;
    var approved = {}; (p.approvedBackdates||[]).forEach(function(d){ approved[d]=true; });
    var completedDays = {}; (res.responses||[]).forEach(function(r){ completedDays[r.day]=true; });
    var apBox = $("mdApprovals"); apBox.innerHTML = "";
    var apTitle = document.createElement("div"); apTitle.className = "stat";
    apTitle.textContent = "Backdate approvals · current day " + currentDay;
    apBox.appendChild(apTitle);
    var pending = []; var approvable = [];
    for(var d=0; d<currentDay; d++){
      if(completedDays[d]) continue;
      if(approved[d]) pending.push(d); else approvable.push(d);
    }
    if(pending.length){
      var pl = document.createElement("div"); pl.className = "sub"; pl.style.margin = "6px 0 2px 0";
      pl.textContent = "Pending: Day " + pending.join(", ") + " (approved, awaiting mentee fill).";
      apBox.appendChild(pl);
    }
    if(approvable.length){
      var al = document.createElement("div"); al.className = "sub"; al.style.margin = "6px 0 2px 0";
      al.textContent = "Approve backdate for: ";
      approvable.forEach(function(d){
        var bb = document.createElement("button"); bb.type="button"; bb.className="btn btn-secondary btn-sm"; bb.textContent = "Day "+d;
        bb.addEventListener("click", function(){
          api.approveBackdate({ menteeId: mentorState.selectedId, day: d }).then(function(res){
            if(!res.ok){ toast(res.error || "Could not approve"); return; }
            toast("Approved backdate day " + d); openMentee(mentorState.selectedId);
          });
        });
        al.appendChild(bb);
      });
      apBox.appendChild(al);
    }
    if(!pending.length && !approvable.length){
      var empty = document.createElement("div"); empty.className="sub"; empty.textContent = "No backdates needing approval.";
      apBox.appendChild(empty);
    }

    // Post-submission approval: a backdated day the mentee has already filled
    // and submitted. Distinct from the pre-submission backdate approval above.
    var awaiting = p.awaitingApproval || [];
    if(awaiting.length){
      var spTitle = document.createElement("div"); spTitle.className = "stat";
      spTitle.textContent = "Submitted backdate · approve after submission";
      apBox.appendChild(spTitle);
      var spWrap = document.createElement("div"); spWrap.className = "sub"; spWrap.style.margin = "6px 0 2px 0";
      spWrap.appendChild(document.createTextNode("Approve submitted day: "));
      awaiting.forEach(function(d){
        var sb = document.createElement("button"); sb.type="button"; sb.className="btn btn-primary btn-sm"; sb.textContent = "Approve Day "+d;
        sb.style.marginRight = "6px";
        sb.addEventListener("click", function(){
          api.approveSubmission({ menteeId: mentorState.selectedId, day: d }).then(function(res2){
            if(!res2.ok){ toast(res2.error || "Could not approve"); return; }
            toast("Approved submission day " + d); openMentee(mentorState.selectedId);
          });
        });
        spWrap.appendChild(sb);
      });
      apBox.appendChild(spWrap);
    }

    $("reassignEmail").value = m.mentorEmail || "";
    api.listMentors().then(function(res){
      if(!res.ok) return;
      var dl = $("mentorOptions"); dl.innerHTML = "";
      (res.mentors || []).forEach(function(mt){
        var o = document.createElement("option");
        o.value = mt.email;
        o.textContent = mt.firstName ? (mt.firstName + " (" + mt.email + ")") : mt.email;
        dl.appendChild(o);
      });
    });

    var byDay = {}; (res.responses||[]).forEach(function(r){ byDay[r.day] = r; });
    var commentsByDay = {}; (res.comments||[]).forEach(function(c){ (commentsByDay[c.day] = commentsByDay[c.day] || []).push(c); });

    renderPastAttempts(res);

    var wrap = $("mdRecords"); wrap.innerHTML = "";
    var days = Object.keys(byDay).map(Number).sort(function(a,b){ return a-b; });
    if(!days.length){
      var e = document.createElement("div"); e.className = "bp-empty";
      e.style.background = "var(--color-muted)"; e.style.color = "var(--color-muted-foreground)"; e.style.borderColor = "var(--color-border)";
      e.textContent = "This mentee has not saved any reflections yet.";
      wrap.appendChild(e); return;
    }
    days.forEach(function(day){
      var r = byDay[day];
      var isRecent = (day === days[days.length-1]);
      var card = document.createElement("div"); card.className = "day-record" + (isRecent ? "" : " collapsed");
      card.setAttribute("data-day", day);
      var head = document.createElement("div"); head.className = "dr-head";
      var h = document.createElement("h3"); h.textContent = "Day " + day;
      var when = document.createElement("div"); when.className = "when";
      var whenTxt = "Submitted " + (formatDateTime(r.submittedAt) || "\u2014");
      // "Edited" is reserved for mentee edits of the reflection; mentor
      // remarks get their own added/updated label.
      if (r.updatedAt && r.updatedAt !== r.submittedAt) whenTxt += " \u00b7 edited " + formatDateTime(r.updatedAt);
      if (r.remarksUpdatedAt) whenTxt += " \u00b7 remarks updated " + formatDateTime(r.remarksUpdatedAt);
      else if (r.remarksAddedAt) whenTxt += " \u00b7 remarks added " + formatDateTime(r.remarksAddedAt);
      when.textContent = whenTxt;
      var chev = document.createElement("span"); chev.className = "dr-chev"; chev.setAttribute("aria-hidden","true");
      chev.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
      head.appendChild(h); head.appendChild(when); head.appendChild(chev);
      head.addEventListener("click", function(){
        // Accordion: at most one day record open at a time. Clicking the
        // open day collapses it.
        var wasOpen = !card.classList.contains("collapsed");
        var all = wrap.querySelectorAll(".day-record");
        for (var i = 0; i < all.length; i++) all[i].classList.add("collapsed");
        if (!wasOpen) card.classList.remove("collapsed");
      });
      card.appendChild(head);
      var body = document.createElement("div"); body.className = "dr-body";

      function ans(k, v){
        if(!v) return;
        var a = document.createElement("div"); a.className = "ans";
        var kk = document.createElement("h2"); kk.className = "k"; kk.textContent = k;
        var vv = document.createElement("div"); vv.className = "v"; vv.textContent = v;
        a.appendChild(kk); a.appendChild(vv); body.appendChild(a);
      }
      ans("What is God saying to me through this?", r.whatIsGodSaying);
      ans("How can I apply this truth today?", r.howToApply);
      ans("Step for tomorrow", r.stepTomorrow);
      ans("Other reflections", r.otherReflections);

      var rm = document.createElement("div"); rm.className = "remark-editor";
      var rml = document.createElement("label"); rml.textContent = "Mentor remarks";
      var rmt = document.createElement("textarea"); rmt.placeholder = "Add remarks for this day…"; rmt.value = r.remarks || "";
      var rmb = document.createElement("button"); rmb.type = "button"; rmb.className = "btn btn-primary btn-sm"; rmb.textContent = "Save remarks";
      rmb.addEventListener("click", function(){
        var val = rmt.value.trim(); rmb.disabled = true;
        api.saveMentorRemark({ menteeId: mentorState.selectedId, day: day, remarks: val }).then(function(res2){
          rmb.disabled = false;
          if(!res2.ok){ toast(res2.error || "Could not save remarks"); return; }
          toast("Remarks saved"); openMentee(mentorState.selectedId);
        });
      });
      rm.appendChild(rml); rm.appendChild(rmt); rm.appendChild(rmb); body.appendChild(rm);

      var comments = document.createElement("div"); comments.className = "comments";
      (commentsByDay[day]||[]).forEach(function(c){
        var label = c.author === "mentee" ? ((m.firstName || "Mentee") + " (mentee)") : "Mentor";
        comments.appendChild(commentBubble(c, label));
      });
      var add = document.createElement("div"); add.className = "add-comment";
      var ta = document.createElement("textarea"); ta.placeholder = "Add a mentor comment for this day\u2026";
      var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn btn-primary btn-sm"; btn.textContent = "Add comment";
      btn.addEventListener("click", function(){
        var val = ta.value.trim(); if(!val){ toast("Write a comment first"); return; }
        btn.disabled = true;
        api.addComment({ menteeId: mentorState.selectedId, day: day, comment: val }).then(function(res2){
          if(!res2.ok){ toast(res2.error || "Could not add comment"); btn.disabled=false; return; }
          toast("Comment added"); openMentee(mentorState.selectedId);
        });
      });
      add.appendChild(ta); add.appendChild(btn); comments.appendChild(add);
      body.appendChild(comments);
      card.appendChild(body);
      wrap.appendChild(card);
    });
  }

  // ---------- Settings view ----------
  function initSettings(){
    if(!session.token) return;
    var name = (session.firstName || "").trim();
    var role = session.role === "mentor" ? "Mentor" : "Mentee";
    setText("settingsName", name || "\u2014");
    setText("settingsRole", role);
    setText("settingsEmail", session.email || "\u2014");
    var nameEdit = $("mentorNameEdit");
    if(nameEdit){
      nameEdit.hidden = session.role !== "mentor";
      var nameInput = $("newName"); if(nameInput) nameInput.value = name;
      var nameForm = $("nameForm"); if(nameForm) nameForm.hidden = true;
      var editBtn = $("editNameBtn"); if(editBtn) editBtn.hidden = false;
      var nameErr = $("nameErr"); if(nameErr) nameErr.textContent = "";
    }
    var err = $("changePinErr"); if(err) err.textContent = "";
    var expErr = $("exportErr"); if(expErr) expErr.textContent = "";
    var pinForm = $("changePinForm"); if(pinForm) pinForm.reset();
  }
  function setText(id, txt){ var el = $(id); if(el) el.textContent = txt; }

  function changePin(e){
    e.preventDefault();
    var err = $("changePinErr"); if(err) err.textContent = "";
    var oldPin = $("oldPin").value, newPin = $("newPin").value, confirm = $("newPinConfirm").value;
    if(newPin !== confirm){ if(err) err.textContent = "New PINs do not match."; return; }
    var btn = $("changePinBtn"); if(btn) btn.disabled = true;
    api.changePin({ token: session.token, role: session.role, email: session.email, oldPin: oldPin, newPin: newPin })
      .then(function(res){
        if(btn) btn.disabled = false;
        if(!res || !res.ok){ if(err) err.textContent = (res && res.error) || "Could not update PIN."; return; }
        var f = $("changePinForm"); if(f) f.reset();
        toast("PIN updated");
      }).catch(function(){ if(btn) btn.disabled = false; if(err) err.textContent = "Could not update PIN."; });
  }

  function csvCell(v){
    var s = (v == null) ? "" : String(v);
    if(/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function downloadFile(filename, text){
    try {
      var blob = new Blob([text], { type: "text/csv;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a"); a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
      return true;
    } catch(e){ return false; }
  }
  function exportReflections(){
    var err = $("exportErr"); if(err) err.textContent = "";
    var btn = $("exportBtn"); if(btn) btn.disabled = true;
    if(session.role === "mentor"){ exportMentorSummary(btn, err); return; }
    api.getProgress().then(function(p){
      if(!p || !p.ok){ if(btn) btn.disabled = false; if(err) err.textContent = (p && p.error) || "Could not load progress."; return; }
      var days = Object.keys(p.completed || {}).map(Number).sort(function(a,b){ return a-b; });
      if(!days.length){ if(btn) btn.disabled = false; if(err) err.textContent = "You have no saved reflections to export yet."; return; }
      Promise.all(days.map(function(d){ return api.getDay(d); })).then(function(results){
        var header = ["Day","Submitted","What is God saying","How to apply","Step for tomorrow","Other reflections","Remarks"];
        var rows = [header];
        results.forEach(function(r){
          if(r && r.ok && r.response){
            var d = r.response;
            rows.push([r.day, d.submittedAt || "", d.whatIsGodSaying || "", d.howToApply || "", d.stepTomorrow || "", d.otherReflections || "", d.remarks || ""]);
          }
        });
        var csv = rows.map(function(row){ return row.map(csvCell).join(","); }).join("\n");
        var ok = downloadFile("my-40-day-reflections.csv", csv);
        if(btn) btn.disabled = false;
        if(!ok){ if(err) err.textContent = "Could not create the download."; return; }
        toast("Reflections exported");
      }).catch(function(){ if(btn) btn.disabled = false; if(err) err.textContent = "Could not export reflections."; });
    }).catch(function(){ if(btn) btn.disabled = false; if(err) err.textContent = "Could not export reflections."; });
  }
  function exportMentorSummary(btn, err){
    api.listMentees().then(function(res){
      if(!res || !res.ok){ if(btn) btn.disabled = false; if(err) err.textContent = (res && res.error) || "Could not load mentees."; return; }
      var rows = [["Name","Email","Days done","Current streak","Best streak","Last active"]];
      (res.mentees || []).forEach(function(m){
        rows.push([m.firstName || "", m.email || "", m.daysDone || 0, m.currentStreak || 0, m.longestStreak || 0, m.lastAccessAt || ""]);
      });
      var csv = rows.map(function(row){ return row.map(csvCell).join(","); }).join("\n");
      var ok = downloadFile("mentee-summary.csv", csv);
      if(btn) btn.disabled = false;
      if(!ok){ if(err) err.textContent = "Could not create the download."; return; }
      toast("Mentee summary exported");
    }).catch(function(){ if(btn) btn.disabled = false; if(err) err.textContent = "Could not export mentees."; });
  }

  // ---------- Wire up ----------
  document.addEventListener("DOMContentLoaded", function(){
    var navToggle = document.querySelector(".nav-toggle");
    var headerActions = $("headerActions");
    if(navToggle && headerActions){
      var navBackdrop = $("navBackdrop");
      var navClose = $("navClose");
      navToggle.addEventListener("click", function(){
        var open = headerActions.classList.toggle("is-open");
        if(navBackdrop) navBackdrop.classList.toggle("is-open", open);
        document.body.classList.toggle("drawer-open", open);
        navToggle.setAttribute("aria-expanded", open ? "true":"false");
      });
      if(navBackdrop) navBackdrop.addEventListener("click", closeMenu);
      if(navClose) navClose.addEventListener("click", closeMenu);
      window.addEventListener("resize", function(){ if(window.innerWidth >= 640) closeMenu(); });
      document.addEventListener("keydown", function(e){ if(e.key === "Escape" || e.key === "Esc") closeMenu(); });
    }
    var navEls = document.querySelectorAll("[data-nav]");
    for(var ni=0; ni<navEls.length; ni++){
      navEls[ni].addEventListener("click", function(e){ e.preventDefault(); navTo(this.getAttribute("data-nav")); });
    }

    $("tabMentee").addEventListener("click", function(){ setAuthTab("mentee"); });
    $("tabMentor").addEventListener("click", function(){ setAuthTab("mentor"); });
    $("toSignup").addEventListener("click", function(){ setMenteeMode("signup"); });
    $("toLogin").addEventListener("click", function(){ setMenteeMode("login"); });
    $("toLinkLogin").addEventListener("click", function(){ setMenteeMode("links"); });
    $("toPinLogin").addEventListener("click", function(){ setMenteeMode("login"); });
    $("toMentorLinkLogin").addEventListener("click", function(){ $("mentorLinkLogin").hidden = false; });
    $("toMentorPinLogin").addEventListener("click", function(){ $("mentorLinkLogin").hidden = true; });

    setMenteeMode("login");

    $("pinLoginForm").addEventListener("submit", doPinLogin);
    $("mentorPinForm").addEventListener("submit", doPinLogin);
    $("toForgotPin").addEventListener("click", function(){ doForgotPin("mentee"); });
    $("toMentorForgotPin").addEventListener("click", function(){ doForgotPin("mentor"); });
    $("signupForm").addEventListener("submit", doSignup);
    $("loginForm").addEventListener("submit", doLogin);
    $("mentorLoginForm").addEventListener("submit", doMentorLogin);

    if($("headerSignOut")) $("headerSignOut").addEventListener("click", signOut);
    if($("changePinForm")) $("changePinForm").addEventListener("submit", changePin);
    if($("editNameBtn")) $("editNameBtn").addEventListener("click", function(){
      $("nameForm").hidden = false;
      this.hidden = true;
      $("newName").focus();
    });
    if($("cancelNameBtn")) $("cancelNameBtn").addEventListener("click", function(){
      $("nameForm").hidden = true;
      $("editNameBtn").hidden = false;
      var err = $("nameErr"); if(err) err.textContent = "";
    });
    if($("nameForm")) $("nameForm").addEventListener("submit", function(e){
      e.preventDefault();
      var err = $("nameErr"); if(err) err.textContent = "";
      var name = $("newName").value.trim();
      if(name.length < 2){ if(err) err.textContent = "Please enter your full name."; return; }
      var btn = this.querySelector("button[type=submit]"); if(btn) btn.disabled = true;
      api.updateMentorName(name).then(function(res){
        if(btn) btn.disabled = false;
        if(!res || !res.ok){ if(err) err.textContent = (res && res.error) || "Could not update name."; return; }
        session.firstName = res.name || name;
        try { sessionStorage.setItem(LS.session, JSON.stringify(session)); } catch(e){}
        setText("settingsName", session.firstName);
        $("nameForm").hidden = true;
        $("editNameBtn").hidden = false;
        toast("Name updated");
      }).catch(function(){ if(btn) btn.disabled = false; if(err) err.textContent = "Could not update name."; });
    });
    if($("exportBtn")) $("exportBtn").addEventListener("click", exportReflections);

    var gateEls = document.querySelectorAll("[data-auth-gate]");
    for(var gi=0; gi<gateEls.length; gi++){
      gateEls[gi].addEventListener("click", function(e){
        if(!session.token){
          e.preventDefault();
          navTo("auth");
          toast("Sign in to download the ebook");
        }
      });
    }

    $("reflectionForm").addEventListener("submit", function(e){ e.preventDefault(); save(); });
    ["whatIsGodSaying","howToApply","stepTomorrow","otherReflections"].forEach(function(id){
      $(id).addEventListener("input", function(){ saveDraft(); });
    });
    $("shareBtn").addEventListener("click", share);
    $("prevDay").addEventListener("click", function(){ loadDay(mstate.day - 1); });
    $("nextDay").addEventListener("click", function(){ loadDay(mstate.day + 1); });

    var dsToggle = $("dsToggle");
    if(dsToggle){
      var flipSummary = function(){
        var body = $("dsBody");
        body.hidden = !body.hidden;
        dsToggle.setAttribute("aria-expanded", body.hidden ? "false" : "true");
      };
      dsToggle.addEventListener("click", flipSummary);
      dsToggle.addEventListener("keydown", function(ev){ if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); flipSummary(); } });
    }

    $("refreshMentees").addEventListener("click", loadMenteeList);
    function downloadCsv(res){
      var blob = new Blob(["\ufeff" + res.csv], {type:"text/csv;charset=utf-8;"});
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = res.filename || "records.csv";
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    }
    $("exportMenteesCsv").addEventListener("click", function(){
      api.exportMenteesCsv().then(function(res){
        if(!res.ok){ toast(res.error || "Could not export records."); return; }
        downloadCsv(res);
        toast("CSV exported.");
      });
    });
    $("exportMyRecordCsv").addEventListener("click", function(){
      api.exportMyRecordCsv().then(function(res){
        if(!res.ok){ toast(res.error || "Could not export your record."); return; }
        downloadCsv(res);
        toast("CSV exported.");
      });
    });
    $("exportMenteeRecordBtn").addEventListener("click", function(){
      api.exportMenteeRecordCsv(mentorState.selectedId).then(function(res){
        if(!res.ok){ toast(res.error || "Could not export this record."); return; }
        downloadCsv(res);
        toast("CSV exported.");
      });
    });
    $("exportMenteeArchiveBtn").addEventListener("click", function(){
      api.exportMenteeArchiveCsv(mentorState.selectedId).then(function(res){
        if(!res.ok){ toast(res.error || "Could not export archive records."); return; }
        downloadCsv(res);
        toast("Archive CSV exported.");
      });
    });
    $("resendCertificateBtn").addEventListener("click", function(){
      var btn = this; btn.disabled = true;
      api.resendCompletionEmails(mentorState.selectedId).then(function(res){
        if(!res.ok){ toast(res.error || "Could not resend"); btn.disabled = false; return; }
        toast("Certificate emails queued.");
        btn.disabled = false;
      }).catch(function(){ toast("Could not resend"); btn.disabled = false; });
    });
    $("backToList").addEventListener("click", loadMenteeList);
    if($("refreshMessages")) $("refreshMessages").addEventListener("click", loadMessages);

    $("inviteToggle").addEventListener("click", function(){
      var f = $("inviteForm"); f.hidden = !f.hidden;
      if(!f.hidden){ $("inviteErr").textContent = ""; $("invName").focus(); var today = new Date().toISOString().slice(0,10); if(!$("invStart").value) $("invStart").value = today; }
    });
    $("inviteForm").addEventListener("submit", function(e){
      e.preventDefault();
      $("inviteErr").textContent = "";
      var btn = this.querySelector("button[type=submit]"); btn.disabled = true;
      api.createInvite({ firstName:$("invName").value.trim(), email:$("invEmail").value.trim(), startDate:$("invStart").value }).then(function(res){
        btn.disabled = false;
        if(!res.ok){ $("inviteErr").textContent = res.error || "Could not send invite."; return; }
        $("invName").value = ""; $("invEmail").value = "";
        toast(res.previewLink ? ("Invite created - email sent to " + res.email + ". Link: " + res.previewLink) : ("Invite email sent to " + res.email));
      });
    });

    $("reassignBtn").addEventListener("click", function(){
      var email = $("reassignEmail").value.trim();
      if(!email){ toast("Enter a mentor email"); return; }
      api.reassignMentee({ menteeId: mentorState.selectedId, mentorEmail: email }).then(function(res){
        if(!res.ok){ toast(res.error || "Could not reassign"); return; }
        toast("Assigned to " + email);
        loadMenteeList();
      });
    });

    $("setStartDateBtn").addEventListener("click", function(){
      var sd = $("setStartDate").value.trim(); $("setStartDateErr").textContent = "";
      if(!sd){ $("setStartDateErr").textContent = "Pick a date."; return; }
      var btn = $("setStartDateBtn"); btn.disabled = true;
      api.setStartDate({ menteeId: mentorState.selectedId, startDate: sd }).then(function(res){
        btn.disabled = false;
        if(!res.ok){ $("setStartDateErr").textContent = res.error || "Could not set start date."; return; }
        toast("Start date set to " + res.startDate);
        openMentee(mentorState.selectedId);
      });
    });

    $("restartBtn").addEventListener("click", function(){
      if(mstate.status && mstate.status !== "active"){
        $("haltModal").hidden = true;
        loadDay(firstOpenDayFromState());
        return;
      }
      api.restartJourney().then(function(res){
        if(!res.ok){ toast(res.error || "Could not restart"); return; }
        mstate.restarted = true;
        clearAllDrafts();
        $("haltModal").hidden = true;
        toast("Journey restarted \u2014 your previous attempt was archived \u2014 complete today to start a new streak");
        loadDay(mstate.currentDay || 0);
      });
    });
    $("fillPrevBtn").addEventListener("click", function(){
      var day = parseInt($("fillPrevBtn").getAttribute("data-day") || "0", 10);
      if(day >= 0){ $("haltModal").hidden = true; loadDay(day); }
    });
    $("certificateBtn").addEventListener("click", function(){
      var url = this.getAttribute("data-url");
      if(url) window.open(url, "_blank", "noopener");
    });
    $("beyondSuccessBtn").addEventListener("click", function(){
      var btn = this;
      if(btn.disabled) return;
      btn.disabled = true;
      api.enrollBeyondSuccess().then(function(res){
        if(!res.ok){ btn.disabled = false; toast(res.error || "Could not record your interest."); return; }
        btn.textContent = "Beyond Success \u2014 interest recorded";
        toast("Interest recorded \u2014 complete your enrolment at olaarowolo.com/beyond-success");
        window.open("https://olaarowolo.com/beyond-success", "_blank", "noopener");
      });
    });

    var loginToken = (function(){
      // "magic" is what the server emails use; "login" kept for older links
      try { return new URLSearchParams(location.search).get("login") || new URLSearchParams(location.search).get("magic") || ""; } catch(e){ return ""; }
    })();
    var inviteToken = (function(){
      try { return new URLSearchParams(location.search).get("invite"); } catch(e){ return ""; }
    })();
    if(inviteToken){
      api.claimInvite(inviteToken).then(function(res){
        try { history.replaceState(null, "", location.pathname); } catch(e){}
        if(!res || !res.ok){ toast((res && res.error) || "Invite link invalid or expired"); show("auth"); setAuthTab("mentee"); setMenteeMode("signup"); return; }
        pendingInviteToken = inviteToken;
        pendingInviteStartDate = res.startDate || null;
        setAuthTab("mentee"); setMenteeMode("signup");
        show("auth");
        $("suName").value = res.firstName || "";
        $("suEmail").value = res.email || "";
        $("suEmail").readOnly = true;
        var sw = $("suStartWrap"); var ss = $("suStart");
        if(pendingInviteStartDate){ sw.hidden = false; ss.value = pendingInviteStartDate; } else { sw.hidden = true; ss.value = ""; }
        $("suPin").focus();
        toast("You've been invited \u2014 set your PIN to begin");
      }).catch(function(){ toast("Invite link invalid or expired"); show("auth"); });
    } else if(loginToken){
       api.claimLogin(loginToken).then(function(res){
         try { history.replaceState(null, "", location.pathname); } catch(e){}
         if(!res || !res.ok){ toast((res && res.error) || "Login link invalid or expired"); show("auth"); return; }
         if(res.role === "mentor") enterMentor(res); else enterMentee(res);
       }).catch(function(){ toast("Login link invalid or expired"); show("auth"); });
    } else {
      tryResume();
    }

    api.buildInfo().then(function(info){
      if(info && info.version){
        $("buildTag").textContent = "build " + info.version + (info.mentorCount!=null ? (" \u00b7 mentors " + info.mentorCount) : "");
      }
    }).catch(function(){});
  });
})();

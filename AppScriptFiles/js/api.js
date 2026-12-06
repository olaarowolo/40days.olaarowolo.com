// Shared API and utilities for 40 Days Tracker
// This replaces the inline script in the original Index.html

const TOTAL_DAYS = 40;
const LS_KEYS = {
  mentees: 'pdp.mentees',
  mentors: 'pdp.mentors',
  responses: 'pdp.responses',
  blackpage: 'pdp.blackpage',
  comments: 'pdp.comments',
  session: 'pdp.session',
  auth: 'pdp.auth'
};

const hasServer = typeof google !== 'undefined' && google.script && google.script.run;

// LocalStorage helpers
function readJSON(key, fallback = null) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch { return fallback; }
}

function writeJSON(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

// Simple hash for PIN (local demo only)
function hashPinLocal(pin, salt) {
  let h = 0;
  const s = salt + '|' + pin;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return 'h' + (h >>> 0).toString(16);
}

// Session management
let session = { token: null, role: null, firstName: '', email: '' };

function localIssue(kind, id) {
  const token = 'local-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  const raw = { token, kind, id };
  try { sessionStorage.setItem(LS_KEYS.session, JSON.stringify(raw)); } catch {}
  session.token = token; session.role = kind;
  return token;
}

function localResolve(token) {
  try {
    const raw = JSON.parse(sessionStorage.getItem(LS_KEYS.session) || 'null');
    return raw?.token === token ? raw : null;
  } catch { return null; }
}

function persistSession() {
  const data = { token: session.token, role: session.role, email: session.email || '', firstName: session.firstName || '' };
  try { localStorage.setItem(LS_KEYS.auth, JSON.stringify(data)); } catch {}
  try {
    const h = '#t=' + encodeURIComponent(data.token) +
      '&r=' + encodeURIComponent(data.role) +
      '&e=' + encodeURIComponent(data.email) +
      '&n=' + encodeURIComponent(data.firstName);
    history.replaceState(null, '', h);
  } catch {}
}

function clearSession() {
  try { localStorage.removeItem(LS_KEYS.auth); } catch {}
  try { sessionStorage.removeItem(LS_KEYS.session); } catch {}
  try { history.replaceState(null, '', location.pathname + location.search); } catch {}
}

function readHashSession() {
  const h = location.hash || '';
  if (!h.startsWith('#t=')) return null;
  const params = {};
  h.slice(1).split('&').forEach(kv => {
    const i = kv.indexOf('=');
    if (i > 0) params[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1));
  });
  return params.t ? { token: params.t, role: params.r, email: params.e || '', firstName: params.n || '' } : null;
}

// Data accessors
function localMentees() { return readJSON(LS_KEYS.mentees, {}); }
function localResponses() { return readJSON(LS_KEYS.responses, {}); }
function localComments() { return readJSON(LS_KEYS.comments, {}); }
function localMentors() {
  let m = readJSON(LS_KEYS.mentors, null);
  if (!m) {
    const email = 'olaarowolo.uk@gmail.com', salt = 'default-salt';
    m = {}; m[email] = { mentorId: 'default', firstName: 'Mentor', email, salt, pinHash: hashPinLocal('1234', salt), createdAt: new Date().toISOString() };
    writeJSON(LS_KEYS.mentors, m);
  }
  return m;
}

function findMenteeById(id) {
  const mentees = localMentees();
  for (const key of Object.keys(mentees)) {
    if (mentees[key].menteeId === id) return mentees[key];
  }
  return null;
}

// Streak computation
function computeStreak(completed) {
  const nums = Object.keys(completed).map(Number).sort((a, b) => a - b);
  if (!nums.length) return { current: 0, longest: 0 };
  let longest = 1, run = 1;
  for (let i = 1; i < nums.length; i++) {
    if (nums[i] === nums[i - 1] + 1) run++; else run = 1;
    if (run > longest) longest = run;
  }
  let cur = 1;
  for (let j = nums.length - 1; j > 0; j--) {
    if (nums[j] === nums[j - 1] + 1) cur++; else break;
  }
  return { current: cur, longest };
}

function localKey(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function keyMs(k) {
  const p = String(k).split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getTime();
}

function localCalStats(rows) {
  const set = {};
  (rows || []).forEach(r => {
    if (r?.submittedAt) {
      const d = new Date(r.submittedAt);
      if (!isNaN(d.getTime())) set[localKey(d)] = true;
    }
  });
  const keys = Object.keys(set).sort();
  let longest = 0, run = 0, prev = null;
  keys.forEach(k => {
    if (prev && (keyMs(k) - keyMs(prev)) === 86400000) run++; else run = 1;
    if (run > longest) longest = run;
    prev = k;
  });
  const now = new Date();
  const todayKey = localKey(now);
  let current = 0;
  let cursor = set[todayKey] ? now : new Date(now.getTime() - 86400000);
  if (set[localKey(cursor)]) {
    current = 1;
    let c = new Date(cursor.getTime() - 86400000);
    while (set[localKey(c)]) { current++; c = new Date(c.getTime() - 86400000); }
  }
  const lastKey = keys.length ? keys[keys.length - 1] : null;
  const daysSinceLast = lastKey ? Math.round((keyMs(todayKey) - keyMs(lastKey)) / 86400000) : null;
  return { current, longest, lastKey, todayKey, broken: !!lastKey && daysSinceLast >= 2 };
}

// Date formatting
function formatDateTime(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  try { return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch { return d.toLocaleString(); }
}

// API object (matches the original Index.html API)
export const api = {
  createMentee(p) {
    if (hasServer) return callServer('createMentee', p);
    return new Promise(resolve => {
      const mentees = localMentees();
      const email = String(p.email || '').trim().toLowerCase();
      const pin = String(p.pin || '');
      let invite = null;

      if (p.inviteToken) {
        try { invite = JSON.parse(localStorage.getItem('pdp.invite.' + p.inviteToken) || 'null'); } catch {}
        if (!invite || invite.used || (invite.expiresAt && Date.now() > invite.expiresAt)) {
          return resolve({ ok: false, error: 'This invite link is invalid or has expired.' });
        }
        if (email && email !== invite.email) return resolve({ ok: false, error: 'This invite was issued for a different email.' });
        email = invite.email;
        if (!String(p.firstName || '').trim()) p.firstName = invite.firstName;
      }

      if (!p.firstName) return resolve({ ok: false, error: 'Please enter your name.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return resolve({ ok: false, error: 'Please enter a valid email.' });
      if (!/^\d{4,6}$/.test(pin)) return resolve({ ok: false, error: 'PIN must be 4 to 6 digits.' });
      if (mentees[email]) return resolve({ ok: false, error: 'An account with that email already exists.' });

      const id = 'm-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
      const salt = 'local-' + Date.now().toString(36);
      mentees[email] = {
        menteeId: id, firstName: p.firstName, email, salt,
        pinHash: hashPinLocal(pin, salt), createdAt: new Date().toISOString(),
        lastAccessAt: null, mentorEmail: invite ? invite.mentorEmail : 'olaarowolo.uk@gmail.com', restartedAt: null
      };
      writeJSON(LS_KEYS.mentees, mentees);
      if (invite) { invite.used = true; localStorage.setItem('pdp.invite.' + p.inviteToken, JSON.stringify(invite)); }

      const token = localIssue('mentee', id);
      resolve({ ok: true, menteeId: id, firstName: p.firstName, email, role: 'mentee', token });
    });
  },

  createInvite(p) {
    if (hasServer) return callServer('createInvite', { token: session.token, firstName: p.firstName, email: p.email });
    return new Promise(resolve => {
      p = p || {};
      const email = String(p.email || '').trim().toLowerCase();
      const firstName = String(p.firstName || '').trim();
      if (!firstName) return resolve({ ok: false, error: "Please enter the mentee's name." });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return resolve({ ok: false, error: 'Please enter a valid email.' });
      if (localMentees()[email]) return resolve({ ok: false, error: 'An account with that email already exists.' });

      const token = 'local-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
      const data = { firstName, email, mentorEmail: (session.email || 'olaarowolo.uk@gmail.com').toLowerCase(), used: false, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 };
      localStorage.setItem('pdp.invite.' + token, JSON.stringify(data));
      const url = location.origin + location.pathname + '?invite=' + token;
      resolve({ ok: true, email, previewLink: url });
    });
  },

  claimInvite(token) {
    if (hasServer) return callServer('claimInvite', token);
    return new Promise(resolve => {
      try {
        const raw = localStorage.getItem('pdp.invite.' + token);
        if (!raw) return resolve({ ok: false, error: 'This invite link is invalid or has expired.' });
        const data = JSON.parse(raw);
        if (!data || data.used || (data.expiresAt && Date.now() > data.expiresAt)) return resolve({ ok: false, error: 'This invite link is invalid or has expired.' });
        resolve({ ok: true, firstName: data.firstName, email: data.email, mentorEmail: data.mentorEmail });
      } catch { resolve({ ok: false, error: 'This invite link is invalid or has expired.' }); }
    });
  },

  requestLogin(p) {
    if (hasServer) return callServer('requestLogin', p);
    return new Promise(resolve => {
      const role = p.role === 'mentor' ? 'mentor' : 'mentee';
      const email = String(p.email || '').trim().toLowerCase();
      const token = 'local-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
      localStorage.setItem('pdp.login.' + token, role + ':' + email);
      resolve({ ok: true, previewLink: '?login=' + token });
    });
  },

  claimLogin(token) {
    if (hasServer) return callServer('claimLogin', token);
    return new Promise(resolve => {
      try {
        const raw = localStorage.getItem('pdp.login.' + token);
        if (!raw) return resolve({ ok: false, error: 'This login link is invalid or has expired.' });
        localStorage.removeItem('pdp.login.' + token);
        const i = raw.indexOf(':');
        const role = raw.slice(0, i), email = raw.slice(i + 1);
        if (role === 'mentor') {
          const m = localMentors()[email];
          if (!m) return resolve({ ok: false, error: 'Account not found.' });
          return resolve({ ok: true, role: 'mentor', token: localIssue('mentor', 'mentor'), email, firstName: m.firstName });
        }
        const mentees = localMentees();
        if (!mentees[email]) return resolve({ ok: false, error: 'Account not found.' });
        const mm = mentees[email];
        resolve({ ok: true, role: 'mentee', token: localIssue('mentee', mm.menteeId), email, firstName: mm.firstName });
      } catch { resolve({ ok: false, error: 'This login link is invalid or has expired.' }); }
    });
  },

  verifyPin(p) {
    if (hasServer) return callServer('verifyPin', p);
    return new Promise(resolve => {
      const role = p.role === 'mentor' ? 'mentor' : 'mentee';
      const email = String(p.email || '').trim().toLowerCase();
      const pin = String(p.pin || '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return resolve({ ok: false, error: 'Enter a valid email.' });
      if (!/^\d{4,6}$/.test(pin)) return resolve({ ok: false, error: 'Enter a valid PIN.' });

      if (role === 'mentor') {
        const m = localMentors()[email];
        if (!m) return resolve({ ok: false, error: 'Account not found.' });
        if (!m.pinHash) return resolve({ ok: false, error: 'No PIN is set for this mentor account.' });
        if (hashPinLocal(pin, m.salt) !== m.pinHash) return resolve({ ok: false, error: 'Incorrect PIN.' });
        return resolve({ ok: true, id: m.mentorId, firstName: m.firstName || '', email });
      }

      const mentees = localMentees();
      let mm = null;
      for (const k of Object.keys(mentees)) {
        if (String(mentees[k].email).toLowerCase() === email) { mm = mentees[k]; break; }
      }
      if (!mm) return resolve({ ok: false, error: 'Account not found.' });
      if (!mm.pinHash) return resolve({ ok: false, error: 'No PIN is set for this account. Request a login link instead.' });
      if (hashPinLocal(pin, mm.salt) !== mm.pinHash) return resolve({ ok: false, error: 'Incorrect PIN.' });
      resolve({ ok: true, id: mm.menteeId, firstName: mm.firstName || '', email });
    });
  },

  loginWithPin(p) {
    if (hasServer) return callServer('loginWithPin', p);
    return new Promise(resolve => {
      const role = p.role === 'mentor' ? 'mentor' : 'mentee';
      const email = String(p.email || '').trim().toLowerCase();
      const pin = String(p.pin || '');
      let check;

      if (role === 'mentor') {
        const m = localMentors()[email];
        if (!m) return resolve({ ok: false, error: 'Account not found.' });
        if (!m.pinHash) return resolve({ ok: false, error: 'No PIN is set for this mentor account.' });
        if (hashPinLocal(pin, m.salt) !== m.pinHash) return resolve({ ok: false, error: 'Incorrect PIN.' });
        check = { ok: true, id: m.mentorId, firstName: m.firstName || '', email };
      } else {
        const mentees = localMentees();
        let mm = null;
        for (const k of Object.keys(mentees)) {
          if (String(mentees[k].email).toLowerCase() === email) { mm = mentees[k]; break; }
        }
        if (!mm) return resolve({ ok: false, error: 'Account not found.' });
        if (!mm.pinHash) return resolve({ ok: false, error: 'No PIN is set for this account. Request a login link instead.' });
        if (hashPinLocal(pin, mm.salt) !== mm.pinHash) return resolve({ ok: false, error: 'Incorrect PIN.' });
        mm.lastAccessAt = new Date().toISOString();
        mentees[mm.email] = mm;
        writeJSON(LS_KEYS.mentees, mentees);
        check = { ok: true, id: mm.menteeId, firstName: mm.firstName || '', email };
      }

      if (!check.ok) return resolve(check);
      const token = localIssue(role, check.id);
      resolve({ ok: true, role, token, firstName: check.firstName, email });
    });
  },

  changePin(p) {
    if (hasServer) return callServer('changePin', p);
    return new Promise(resolve => {
      const token = String(p.token || '');
      const role = p.role === 'mentor' ? 'mentor' : 'mentee';
      const email = String(p.email || '').trim().toLowerCase();
      const oldPin = String(p.oldPin || '');
      const newPin = String(p.newPin || '');
      if (!/^\d{4,6}$/.test(newPin)) return resolve({ ok: false, error: 'New PIN must be 4 to 6 digits.' });

      try {
        const raw = JSON.parse(sessionStorage.getItem(LS_KEYS.session) || 'null');
        if (!raw || raw.token !== token || raw.role !== role) return resolve({ ok: false, error: 'Session required. Sign in again.' });
      } catch { return resolve({ ok: false, error: 'Session required. Sign in again.' }); }

      let verified = false;
      if (role === 'mentor') {
        const m = localMentors()[email];
        if (!m || !m.pinHash || hashPinLocal(oldPin, m.salt) !== m.pinHash) return resolve({ ok: false, error: 'Incorrect PIN.' });
        verified = true;
      } else {
        const mentees = localMentees();
        let mm = null;
        for (const k of Object.keys(mentees)) {
          if (String(mentees[k].email).toLowerCase() === email) { mm = mentees[k]; break; }
        }
        if (!mm || !mm.pinHash || hashPinLocal(oldPin, mm.salt) !== mm.pinHash) return resolve({ ok: false, error: 'Incorrect PIN.' });
        verified = mm;
      }
      if (!verified) return resolve({ ok: false, error: 'Incorrect PIN.' });

      const salt = 'local-' + Date.now().toString(36);
      if (role === 'mentor') {
        const mentors = localMentors();
        mentors[email].salt = salt;
        mentors[email].pinHash = hashPinLocal(newPin, salt);
        writeJSON(LS_KEYS.mentors, mentors);
      } else {
        verified.salt = salt;
        verified.pinHash = hashPinLocal(newPin, salt);
        mentees[verified.email] = verified;
        writeJSON(LS_KEYS.mentees, mentees);
      }
      resolve({ ok: true });
    });
  },

  buildInfo() {
    if (hasServer) return callServer('buildInfo');
    return Promise.resolve({ version: 'local' });
  },

  listMentors() {
    if (hasServer) return callServer('listMentors', session.token);
    const out = Object.keys(localMentors()).map(e => {
      const m = localMentors()[e];
      return { mentorId: m.menteeId || m.mentorId, firstName: m.firstName, email: m.email };
    });
    return Promise.resolve({ ok: true, mentors: out });
  },

  reassignMentee(p) {
    if (hasServer) return callServer('reassignMentee', session.token, p);
    return new Promise(resolve => {
      const target = String(p.mentorEmail || '').trim().toLowerCase();
      if (!localMentors()[target]) return resolve({ ok: false, error: 'Target mentor not found.' });
      const mentees = localMentees();
      const m = findMenteeById(p.menteeId);
      if (!m) return resolve({ ok: false, error: 'Mentee not found.' });
      m.mentorEmail = target;
      mentees[m.email] = m;
      writeJSON(LS_KEYS.mentees, mentees);
      resolve({ ok: true, mentorEmail: target });
    });
  },

  signOut() {
    if (hasServer && session.token) return callServer('signOut', session.token);
    clearSession();
    session = { token: null, role: null, firstName: '', email: '' };
    return Promise.resolve({ ok: true });
  },

  restartJourney() {
    if (hasServer) return callServer('restartJourney', session.token);
    return new Promise(resolve => {
      const me = localResolve(session.token);
      if (!me) return resolve({ ok: false, error: 'Session expired.' });
      const mentees = localMentees();
      const m = findMenteeById(me.id);
      if (m) { m.restartedAt = new Date().toISOString(); mentees[m.email] = m; writeJSON(LS_KEYS.mentees, mentees); }
      resolve({ ok: true });
    });
  },

  getProgress() {
    if (hasServer) return callServer('getMenteeProgress', session.token);
    return new Promise(resolve => {
      const me = localResolve(session.token);
      if (!me) return resolve({ ok: false, error: 'Session expired.' });
      const all = localResponses();
      const rows = all[me.id] || {};
      const completed = {};
      Object.keys(rows).forEach(d => { completed[d] = true; });
      const count = Object.keys(completed).length;
      let current = 1;
      for (let i = 1; i <= TOTAL_DAYS; i++) { if (!completed[i]) { current = i; break; } current = TOTAL_DAYS; }
      const st = computeStreak(completed);
      const arr = Object.keys(rows).map(d => rows[d]);
      const cal = localCalStats(arr);
      const m = findMenteeById(me.id);
      resolve({
        ok: true, total: TOTAL_DAYS, completed, completedCount: count, currentDay: current,
        currentStreak: st.current, longestStreak: st.longest,
        calendarStreak: cal.current, bestCalendarStreak: cal.longest,
        lastSubmitDate: cal.lastKey, submittedToday: cal.lastKey === cal.todayKey,
        streakBroken: cal.broken, firstName: m?.firstName || '', email: m?.email || ''
      });
    });
  },

  getDay(day) {
    if (hasServer) return callServer('getMenteeDay', session.token, day);
    return new Promise(resolve => {
      const me = localResolve(session.token);
      if (!me) return resolve({ ok: false, error: 'Session expired.' });
      const rows = localResponses()[me.id] || {};
      const comments = (localComments()[me.id] || {})[day] || [];
      resolve({ ok: true, day, response: rows[day] || null, comments });
    });
  },

  saveDay(payload) {
    if (hasServer) return callServer('saveMenteeDay', session.token, payload);
    return new Promise(resolve => {
      const me = localResolve(session.token);
      if (!me) return resolve({ ok: false, error: 'Session expired.' });
      const all = localResponses();
      all[me.id] = all[me.id] || {};
      const now = new Date().toISOString();
      const existing = all[me.id][payload.day];
      all[me.id][payload.day] = {
        day: payload.day,
        firstName: (findMenteeById(me.id) || {}).firstName || '',
        whatIsGodSaying: payload.whatIsGodSaying,
        howToApply: payload.howToApply,
        stepTomorrow: payload.stepTomorrow,
        otherReflections: payload.otherReflections,
        remarks: payload.remarks,
        submittedAt: existing ? existing.submittedAt : now,
        updatedAt: now
      };
      writeJSON(LS_KEYS.responses, all);
      resolve({ ok: true, day: payload.day, submittedAt: now, updatedAt: now });
    });
  },

  share(payload) {
    if (hasServer) return callServer('shareMenteeBlackPage', session.token, payload);
    return new Promise(resolve => {
      const me = localResolve(session.token);
      if (!me) return resolve({ ok: false, error: 'Session expired.' });
      const posts = readJSON(LS_KEYS.blackpage, []);
      const m = findMenteeById(me.id);
      posts.push({ firstName: m?.firstName || 'A traveler', day: payload.day, thirdQuestion: payload.thirdQuestion, createdAt: new Date().toISOString() });
      writeJSON(LS_KEYS.blackpage, posts);
      resolve({ ok: true });
    });
  },

  getBlackPage() {
    if (hasServer) return callServer('getBlackPage');
    return Promise.resolve(readJSON(LS_KEYS.blackpage, []));
  },

  listMentees() {
    if (hasServer) return callServer('listMentees', session.token);
    return new Promise(resolve => {
      const mentees = localMentees();
      const all = localResponses();
      const meEmail = (session.email || '').toLowerCase();
      const out = Object.keys(mentees).map(email => {
        const m = mentees[email];
        if (String(m.mentorEmail || 'olaarowolo.uk@gmail.com').toLowerCase() !== meEmail) return null;
        const rows = all[m.menteeId] || {};
        const completed = {};
        Object.keys(rows).forEach(d => { completed[d] = true; });
        const st = computeStreak(completed);
        return {
          menteeId: m.menteeId, firstName: m.firstName, email: m.email,
          mentorEmail: m.mentorEmail || 'olaarowolo.uk@gmail.com',
          createdAt: m.createdAt, lastAccessAt: m.lastAccessAt,
          daysDone: Object.keys(completed).length, currentStreak: st.current,
          longestStreak: st.longest, currentDay: 1
        };
      }).filter(Boolean);
      resolve({ ok: true, mentees: out });
    });
  },

  getMenteeRecord(menteeId) {
    if (hasServer) return callServer('getMenteeRecord', session.token, menteeId);
    return new Promise(resolve => {
      const m = findMenteeById(menteeId);
      if (!m) return resolve({ ok: false, error: 'Not found.' });
      if (String(m.mentorEmail || 'olaarowolo.uk@gmail.com').toLowerCase() !== (session.email || '').toLowerCase()) {
        return resolve({ ok: false, error: 'This mentee is not assigned to you.' });
      }
      const rows = localResponses()[menteeId] || {};
      const comments = localComments()[menteeId] || {};
      const responses = Object.keys(rows).map(d => rows[d]);
      const flat = [];
      Object.keys(comments).forEach(d => (comments[d] || []).forEach(c => flat.push({ day: Number(d), comment: c.comment, createdAt: c.createdAt })));
      const completed = {};
      responses.forEach(r => { completed[r.day] = true; });
      const st = computeStreak(completed);
      resolve({ ok: true, mentee: m, responses, comments: flat, progress: { completed, completedCount: Object.keys(completed).length, currentStreak: st.current, longestStreak: st.longest } });
    });
  },

  addComment(payload) {
    if (hasServer) return callServer('addComment', session.token, payload);
    return new Promise(resolve => {
      const me = localResolve(session.token);
      if (!me || me.kind !== 'mentor') return resolve({ ok: false, error: 'Mentor session required.' });
      const all = localComments();
      all[payload.menteeId] = all[payload.menteeId] || {};
      all[payload.menteeId][payload.day] = all[payload.menteeId][payload.day] || [];
      all[payload.menteeId][payload.day].push({ comment: payload.comment, createdAt: new Date().toISOString() });
      writeJSON(LS_KEYS.comments, all);
      resolve({ ok: true });
    });
  }
};

function callServer(fn, ...args) {
  return new Promise((resolve, reject) => {
    if (!hasServer) { reject(new Error('no-server')); return; }
    google.script.run
      .withSuccessHandler(res => {
        if (res && res.ok === false && res.error && /session required|session expired/i.test(res.error)) {
          // Session expired - could trigger sign out
        }
        resolve(res);
      })
      .withFailureHandler(reject)
      [fn](...args);
  });
}

// Export utilities
export { TOTAL_DAYS, LS_KEYS, readJSON, writeJSON, hashPinLocal, computeStreak, formatDateTime, session, persistSession, clearSession, readHashSession, localMentees, localResponses, localComments, localMentors, findMenteeById };
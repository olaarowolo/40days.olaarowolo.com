/**
 * 40 Days Purpose Driven Life Tracker  –  Backend (Google Apps Script, V8)
 *
 * Public API (callable via google.script.run):
 *   Auth:      signUp, signIn, requestMagicLink, redeemMagicLink, redeemInvite,
 *              requestPinReset (emails temporary PIN), loginWithPin, changePin
 *   Mentee:    getMyRecord, saveResponse, restartJourney, shareBlackPage, getBlackPage
 *   Mentor:    getMentorDashboard, getMenteeDetail, addComment, reassignMentee,
 *              inviteMentee, listInvites
 *   Notify:    notifyMentee (mentor -> mentee two-way), sendDailyReminders
 * 
 * One-time: run setup() from the editor before first use.
 */

// ----------------------------- CONFIG ---------------------------------------

var CONFIG = {
  SPREADSHEET_ID_PROP: 'SPREADSHEET_ID',
  PEPPER_PROP: 'AUTH_PEPPER',
  SESSION_TTL_MS: 6 * 60 * 60 * 1000,      // ~6h
  REMEMBER_TTL_MS: 30 * 24 * 60 * 60 * 1000, // 30 days ("keep me signed in")
  PINRESET_TTL_MS: 15 * 60 * 1000,         // 15 min (temporary reset PIN)
  MAGIC_TTL_MS: 15 * 60 * 1000,            // 15 min
  INVITE_TTL_MS: 7 * 24 * 60 * 60 * 1000,  // 7 days
  JOURNEY_DAYS: 40,
  DEFAULT_MENTOR: 'olaarowolo.uk@gmail.com',
  REMINDER_HOUR: 8,
  SENDER_NAME: '40 Days Tracker',
  REVOKED_PROP: 'REVOKED_TOKENS',
  TABS: ['Mentees', 'Mentors', 'Responses', 'BlackPage', 'MentorComments', 'Invites', 'BackdateApprovals', 'SubmissionApprovals', 'Messages', 'ResponsesArchive']
};

var HEADERS = {
  Mentees: ['MenteeId', 'Name', 'Email', 'PinHash', 'Salt', 'MentorEmail', 'StartDate', 'CreatedAt'],
  Mentors: ['MentorId', 'Name', 'Email', 'PinHash', 'Salt', 'CreatedAt'],
  Responses: ['ResponseId', 'MenteeId', 'Day', 'Q1', 'Q2', 'Q3', 'OtherReflections', 'Remarks', 'SubmittedAt', 'UpdatedAt'],
  BlackPage: ['PostId', 'MenteeId', 'AuthorName', 'Day', 'Text', 'CreatedAt'],
  MentorComments: ['CommentId', 'MenteeId', 'MentorEmail', 'Day', 'Text', 'CreatedAt'],
  Invites: ['InviteId', 'Token', 'Name', 'Email', 'MentorEmail', 'Type', 'StartDate', 'CreatedAt', 'ExpiresAt', 'Used'],
  BackdateApprovals: ['ApprovalId', 'MenteeId', 'MentorEmail', 'Day', 'CreatedAt', 'Used'],
  SubmissionApprovals: ['ApprovalId', 'MenteeId', 'MentorEmail', 'Day', 'CreatedAt', 'Approved'],
  Messages: ['MessageId', 'FromEmail', 'ToEmail', 'MenteeId', 'Body', 'CreatedAt', 'Read']
};
HEADERS.ResponsesArchive = HEADERS.Responses.concat(['AttemptNo', 'ArchivedAt']);

// ----------------------------- SETUP ----------------------------------------

function setup() {
  var props = PropertiesService.getScriptProperties();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    var id = props.getProperty(CONFIG.SPREADSHEET_ID_PROP);
    if (id) {
      ss = SpreadsheetApp.openById(id);
    } else {
      ss = SpreadsheetApp.create('40 Days Purpose Driven Life');
      props.setProperty(CONFIG.SPREADSHEET_ID_PROP, ss.getId());
    }
  } else {
    props.setProperty(CONFIG.SPREADSHEET_ID_PROP, ss.getId());
  }
  CONFIG.TABS.forEach(function (tab) {
    var sheet = ss.getSheetByName(tab) || ss.insertSheet(tab);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, HEADERS[tab].length).setValues([HEADERS[tab]]).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });
  if (!props.getProperty(CONFIG.PEPPER_PROP)) {
    props.setProperty(CONFIG.PEPPER_PROP, Utilities.getUuid() + Utilities.getUuid());
  }
  seedSampleUsers_();
  var olaPassword = seedMentorOlaarowolo_();
  installDailyTrigger_();
  return 'Setup complete. Tabs: ' + CONFIG.TABS.join(', ') + ' | Mentor olaarowolo.uk@gmail.com password: ' + olaPassword;
}

function seedMentorOlaarowolo_() {
  var password = String(Math.floor(100000 + Math.random() * 900000));
  upsertMentor_('Ola Arowolo', 'olaarowolo.uk@gmail.com', password);
  Logger.log('Created mentor olaarowolo.uk@gmail.com with password: ' + password);
  return password;
}

function seedSampleUsers_() {
  var mentors = sheet_( 'Mentors' ).getDataRange().getValues();
  if (mentors.length <= 1) {
    upsertMentor_('Mara Wells', CONFIG.DEFAULT_MENTOR, 'password123');
    upsertMentor_('Daniel Cho', 'daniel.cho@example.com', 'password123');
  }
  var mentees = sheet_('Mentees').getDataRange().getValues();
  if (mentees.length <= 1) {
    var start = new Date();
    upsertMentee_('Grace Kim', 'grace@example.com', 'grace123', CONFIG.DEFAULT_MENTOR, start);
    upsertMentee_('Samuel Ortiz', 'samuel@example.com', 'samuel123', CONFIG.DEFAULT_MENTOR, start);
    upsertMentee_('Priya Nair', 'priya@example.com', 'priya123', 'daniel.cho@example.com', start);
  }
  seedSampleResponses_();
}

function seedSampleResponses_() {
  var sheet = sheet_('Responses');
  if (sheet.getLastRow() > 1) return;
  var mentees = readAll_('Mentees');
  var today = new Date();
  mentees.slice(0, 3).forEach(function (m, mi) {
    var days = 3 + mi;
    for (var d = 0; d <= days; d++) {
      var dayDate = new Date(today.getTime() - (days - d) * 86400000);
      sheet.appendRow([
        Utilities.getUuid(), m.MenteeId, d,
        'Sample answer Q1 day ' + d, 'Sample answer Q2 day ' + d, 'Sample answer Q3 day ' + d,
        'Other reflections sample ' + d, 'Remarks sample ' + d,
        dayDate, dayDate
      ]);
    }
  });
}

function installDailyTrigger_() {
  var existing = ScriptApp.getProjectTriggers();
  var handlers = ['sendDailyReminders', 'sendBrokenStreakReminder6h', 'sendBrokenStreakReminder3h', 'sendBrokenStreakReminder1h', 'sendStreakBrokenNotification'];
  handlers.forEach(function (name) {
    var has = existing.some(function (t) { return t.getHandlerFunction() === name; });
    if (!has) {
      var hour = name === 'sendDailyReminders' ? CONFIG.REMINDER_HOUR
        : name === 'sendBrokenStreakReminder6h' ? 18
        : name === 'sendBrokenStreakReminder3h' ? 21
        : name === 'sendBrokenStreakReminder1h' ? 23 : 1;
      ScriptApp.newTrigger(name).timeBased().everyDays(1).atHour(hour).create();
    }
  });
}

// ----------------------------- STORAGE HELPERS ------------------------------

function ss_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(CONFIG.SPREADSHEET_ID_PROP);
  if (!id) throw new Error('Run setup() first.');
  return SpreadsheetApp.openById(id);
}

function sheet_(name) {
  var s = ss_().getSheetByName(name);
  if (!s) throw new Error('Missing tab: ' + name + '. Run setup().');
  return s;
}

function readAll_(name) {
  var values = sheet_(name).getDataRange().getValues();
  var headers = values.shift();
  return values.map(function (row) {
    var obj = {};
    headers.forEach(function (h, i) { obj[h] = row[i]; });
    return obj;
  });
}

function appendRow_(name, obj) {
  var headers = HEADERS[name];
  var row = headers.map(function (h) { return obj[h] !== undefined ? obj[h] : ''; });
  sheet_(name).appendRow(row);
  return obj;
}

function updateRow_(name, keyField, keyValue, patch) {
  var sheet = sheet_(name);
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var keyIdx = headers.indexOf(keyField);
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][keyIdx]) === String(keyValue)) {
      headers.forEach(function (h, j) {
        if (patch.hasOwnProperty(h)) values[i][j] = patch[h];
      });
      sheet.getRange(i + 1, 1, 1, headers.length).setValues([values[i]]);
      return true;
    }
  }
  return false;
}

function newId_() { return Utilities.getUuid(); }
function now_() { return new Date(); }
function iso_(v) {
  if (v == null || v === '') return null;
  var d = (v instanceof Date) ? v : new Date(v);
  if (isNaN(d.getTime())) return (typeof v === 'string') ? v : null;
  return d.toISOString();
}
function pepper_() { return PropertiesService.getScriptProperties().getProperty(CONFIG.PEPPER_PROP); }

// ----------------------------- CRYPTO / AUTH --------------------------------

function hashPin_(pin, salt) {
  salt = salt || Utilities.getUuid();
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin + ':' + pepper_(), Utilities.Charset.UTF_8);
  var hex = raw.map(function (b) { return ('0' + (b < 0 ? b + 256 : b).toString(16)).slice(-2); }).join('');
  return { hash: hex, salt: salt };
}

function verifyPin_(pin, salt, expectedHash) {
  return hashPin_(pin, salt).hash === expectedHash;
}

// Parses 'YYYY-MM-DD' as script-timezone midnight. new Date('YYYY-MM-DD')
// parses as UTC midnight, which in timezones behind UTC lands on the previous
// local day and shifts the whole day count by one. Other formats fall through
// to new Date(). Returns null for unparseable input.
function parseStartDate_(v) {
  if (v instanceof Date) return v;
  var s = String(v || '');
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

// ---- PIN brute-force lockout (Script Properties, per role+email) ----
var PIN_MAX_ATTEMPTS = 5;
var PIN_LOCK_MS = 15 * 60 * 1000;

function assertPinNotLocked_(role, email) {
  var lockedUntil = Number(PropertiesService.getScriptProperties().getProperty('PINLOCK_' + role + '_' + email) || 0);
  if (lockedUntil && Date.now() < lockedUntil) {
    var mins = Math.ceil((lockedUntil - Date.now()) / 60000);
    throw new Error('Too many failed attempts. Try again in ' + mins + ' minute(s).');
  }
}

// Returns true when this failure triggered a lockout (so the caller can
// notify the account owner).
function recordPinFailure_(role, email) {
  var props = PropertiesService.getScriptProperties();
  var key = 'PINFAIL_' + role + '_' + email;
  var count = Number(props.getProperty(key) || 0) + 1;
  if (count >= PIN_MAX_ATTEMPTS) {
    props.setProperty('PINLOCK_' + role + '_' + email, String(Date.now() + PIN_LOCK_MS));
    props.deleteProperty(key);
    return true;
  }
  props.setProperty(key, String(count));
  return false;
}

function clearPinFailures_(role, email) {
  var props = PropertiesService.getScriptProperties();
  props.deleteProperty('PINFAIL_' + role + '_' + email);
  props.deleteProperty('PINLOCK_' + role + '_' + email);
}

// ---- Pending PIN reset (temporary PIN emailed to the user) ----
function pinResetPropKey_(email) {
  return 'PINRESET_' + String(email || '').toLowerCase();
}

function getPendingPinReset_(email) {
  var props = PropertiesService.getScriptProperties();
  var raw = props.getProperty(pinResetPropKey_(email));
  if (!raw) return null;
  var reset;
  try { reset = JSON.parse(raw); } catch (e) { props.deleteProperty(pinResetPropKey_(email)); return null; }
  if (!reset || !reset.exp || reset.exp < Date.now()) { props.deleteProperty(pinResetPropKey_(email)); return null; }
  return reset;
}

function setPendingPinReset_(email, reset) {
  PropertiesService.getScriptProperties().setProperty(pinResetPropKey_(email), JSON.stringify(reset));
}

function clearPendingPinReset_(email) {
  PropertiesService.getScriptProperties().deleteProperty(pinResetPropKey_(email));
}

function signToken_(payload) {
  var body = Utilities.base64EncodeWebSafe(JSON.stringify(payload));
  var sig = Utilities.computeHmacSha256Signature(body, pepper_());
  // computeHmacSha256Signature returns byte[]; convert to hex string
  var sigHex = sig.map(function (b) { return ('0' + (b < 0 ? b + 256 : b).toString(16)).slice(-2); }).join('');
  return body + '.' + sigHex;
}

function verifyToken_(token) {
  if (!token || token.indexOf('.') < 0) return null;
  var parts = token.split('.');
  var body = parts[0], sigHex = parts[1];
  var expected = Utilities.computeHmacSha256Signature(body, pepper_())
    .map(function (b) { return ('0' + (b < 0 ? b + 256 : b).toString(16)).slice(-2); }).join('');
  if (expected !== sigHex) return null;
  try {
    var payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(body)).getDataAsString());
    if (payload.exp && payload.exp < Date.now()) return null;
    return payload;
  } catch (e) { return null; }
}

function issueSession_(email, role, ttlMs) {
  var payload = { email: email, role: role, exp: Date.now() + (ttlMs || CONFIG.SESSION_TTL_MS), iat: Date.now() };
  return signToken_(payload);
}

// ---- Server-side revocation: sign-out truly invalidates the token ----
function tokenKey_(token) {
  var hex = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(token), Utilities.Charset.UTF_8);
  return hex.map(function (b) { return ('0' + (b < 0 ? b + 256 : b).toString(16)).slice(-2); }).join('');
}

function revokeToken_(token) {
  var props = PropertiesService.getScriptProperties();
  var map = {};
  try { var raw = props.getProperty(CONFIG.REVOKED_PROP); if (raw) map = JSON.parse(raw); } catch (e) { map = {}; }
  var payload = verifyToken_(token);
  var now = Date.now();
  map[tokenKey_(token)] = (payload && payload.exp) ? payload.exp : now + CONFIG.SESSION_TTL_MS;
  var pruned = {};
  Object.keys(map).forEach(function (k) { if (map[k] > now) pruned[k] = map[k]; });
  props.setProperty(CONFIG.REVOKED_PROP, JSON.stringify(pruned));
}

function isTokenRevoked_(token) {
  var props = PropertiesService.getScriptProperties();
  var raw = props.getProperty(CONFIG.REVOKED_PROP);
  if (!raw) return false;
  var map;
  try { map = JSON.parse(raw); } catch (e) { return false; }
  var key = tokenKey_(token);
  if (!Object.prototype.hasOwnProperty.call(map, key)) return false;
  // Prune expired entries so the property cannot grow without bound
  var now = Date.now();
  var pruned = {};
  Object.keys(map).forEach(function (k) { if (map[k] > now) pruned[k] = map[k]; });
  if (Object.keys(pruned).length !== Object.keys(map).length) props.setProperty(CONFIG.REVOKED_PROP, JSON.stringify(pruned));
  return true;
}

function requireSession_(token, role) {
  var s = verifyToken_(token);
  if (!s) throw new Error('Session expired or invalid. Please sign in again.');
  if (isTokenRevoked_(token)) throw new Error('Session expired or invalid. Please sign in again.');
  if (role && s.role !== role) throw new Error('Not authorized for this action.');
  return s;
}

// ----------------------------- EMAIL ----------------------------------------

function sendEmail_(to, subject, htmlBody, textBody) {
  MailApp.sendEmail({
    to: to,
    subject: subject,
    htmlBody: htmlBody,
    body: textBody || stripHtml_(htmlBody),
    name: CONFIG.SENDER_NAME
  });
}

function stripHtml_(html) {
  return String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function emailShell_(title, subtitle, innerHtml) {
  return '' +
    '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>' +
    '<body style="margin:0;padding:0;background:#FFFBEB;font-family:\'Nunito Sans\',system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0F172A;-webkit-text-size-adjust:100%;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFBEB;padding:24px 16px;">' +
    '<tr><td align="center">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #FAEEE1;border-radius:24px;overflow:hidden;box-shadow:0 6px 12px rgba(180,160,120,0.18),0 -6px 12px rgba(255,255,255,0.9);">' +
    '<tr><td align="center" style="background:linear-gradient(135deg,#F59E0B,#D97706);padding:32px 24px;">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:552px;">' +
    '<tr><td align="center">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;"><tr>' +
    '<td style="padding:0 14px 0 0;vertical-align:middle;">' +
    '<img src="https://olaarowolo.com/assets/img/favicon/olaarowolo.com_logo_black.png" alt="Dr Ola Arowolo" width="150" style="display:block;width:150px;height:auto;border:0;outline:none;text-decoration:none;" />' +
    '</td>' +
    '<td style="padding:0 14px 0 0;color:#000000;font-family:\'Varela Round\',\'Nunito Sans\',sans-serif;font-size:28px;font-weight:300;vertical-align:middle;">|</td>' +
    '<td style="vertical-align:middle;">' +
    '<h1 style="margin:0;color:#000000;font-family:\'Varela Round\',\'Nunito Sans\',sans-serif;font-size:22px;font-weight:400;letter-spacing:0.2px;">' + title + '</h1>' +
    '</td></tr></table>' +
    (subtitle ? '<p style="margin:6px 0 0;color:#FFFFFF;font-size:14px;font-weight:600;">' + subtitle + '</p>' : '') +
    '</td></tr>' +
    '</table>' +
    '</td></tr>' +
    '<tr><td style="padding:32px 24px;">' + innerHtml + '</td></tr>' +
    '<tr><td style="background:#FCF6F0;border-top:1px solid #FAEEE1;padding:24px 24px 16px;">' +
    '<p style="margin:0;font-family:\'Nunito Sans\',sans-serif;font-size:12px;color:#6D28D9;text-align:center;line-height:1.5;">40 Days Purpose Driven Life Tracker</p>' +
    '</td></tr>' +
    '</table>' +
    '</td></tr>' +
    '</table>' +
    '</body></html>';
}

function emailButton_(href, label, primary) {
  if (primary !== false) {
    return '<a href="' + href + '" style="display:inline-block;background:#D97706;color:#000000;' +
      'text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:15px;font-weight:600;' +
      'padding:14px 28px;border-radius:14px;border:none;box-shadow:0 4px 6px rgba(217,119,6,0.28);">' + label + '</a>';
  }
  return '<a href="' + href + '" style="display:inline-block;background:transparent;color:#D97706;' +
    'text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;' +
    'padding:12px 24px;border:2px solid #D97706;border-radius:14px;">' + label + '</a>';
}

function webAppUrl_() {
  return ScriptApp.getService().getUrl() || '';
}

function emailLogin_(to, link) {
  var html = emailShell_('Your login link', 'Sign in to your 40 Days tracker',
    '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">Use the button below to sign in. This link expires in 15 minutes and works once.</p>' +
    emailButton_(link, 'Sign in now') +
    '<p style="margin:24px 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Keep going beyond 40 days</p>' +
    '<p style="margin:0 0 10px;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">Continue your growth with <strong style="color:#D97706;">Beyond Success</strong>, a 7-week leadership programme facilitated by Dr. Olasunkanmi Arowolo, built on "Transformation Tables" &ndash; small groups that meet weekly to grow in Attitude, Personal Growth, Priorities, Relationships, and Significance. Keep going beyond 40 days and earn a certificate signed by John Maxwell.</p>' +
    '<p style="margin:0 0 0;"><a href="https://olaarowolo.com/beyond-success" style="display:inline-block;background:#D97706;color:#000000;text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;padding:12px 20px;border-radius:12px;">Join the next cohort</a></p>');
  sendEmail_(to, 'Your 40 Days login link', html,
    'Sign in: ' + link + ' (expires in 15 minutes)');
}

function emailInvite_(to, name, mentorEmail, link) {
  var html = emailShell_('You are invited', 'Join the 40 Days journey',
    '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">Hi ' + escapeHtml_(name) + ', <strong style="color:#D97706;">' + escapeHtml_(mentorEmail) + '</strong> invited you to the 40 Days journey.</p>' +
    emailButton_(link, 'Accept invite & set PIN') +
    '<p style="margin:24px 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Keep going beyond 40 days</p>' +
    '<p style="margin:0 0 10px;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">Continue your growth with <strong style="color:#D97706;">Beyond Success</strong>, a 7-week leadership programme facilitated by Dr. Olasunkanmi Arowolo, built on "Transformation Tables" &ndash; small groups that meet weekly to grow in Attitude, Personal Growth, Priorities, Relationships, and Significance. Keep going beyond 40 days and earn a certificate signed by John Maxwell.</p>' +
    '<p style="margin:0 0 0;"><a href="https://olaarowolo.com/beyond-success" style="display:inline-block;background:#D97706;color:#000000;text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;padding:12px 20px;border-radius:12px;">Join the next cohort</a></p>');
  sendEmail_(to, 'Invitation to 40 Days Purpose Driven Life', html,
    'Accept invite: ' + link + ' (expires in 7 days)');
}

function emailReminder_(to, name, streak, daysDone, link, hoursLeft) {
  var tiles = '';
  for (var i = 1; i <= 40; i++) {
    var done = i <= daysDone;
    var current = i === daysDone + 1;
    var color = done ? '#059669' : '#FAEEE1';
    tiles += '<td width="5%" height="24" align="center" style="background:' + color +
      ';border-radius:3px;' + (current ? 'outline:2px solid #D97706;outline-offset:1px;' : '') + '"></td>';
    if (i === 20) tiles += '</tr><tr>';
  }
  var countdown = '';
  if (hoursLeft) {
    var label = hoursLeft === 1 ? '1 hour' : hoursLeft + ' hours';
    countdown = '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:15px;color:#DC2626;font-weight:600;line-height:1.6;">\u23F1 Only ' + label + ' left today to restart your journey or backdate the missed day before it locks.</p>';
  }
  var html = emailShell_('Day ' + (daysDone + 1) + ' awaits, ' + name, 'Keep your streak going',
    '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">Current streak: <strong style="color:#059669;">' + streak + '</strong> days. Days done: <strong>' + daysDone + '/40</strong>.</p>' +
    countdown +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="2" style="margin:0 0 20px;table-layout:fixed;"><tr>' + tiles + '</tr></table>' +
    emailButton_(link, 'Continue today') +
    '<p style="margin:24px 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Keep going beyond 40 days</p>' +
    '<p style="margin:0 0 10px;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">Continue your growth with <strong style="color:#D97706;">Beyond Success</strong>, a 7-week leadership programme facilitated by Dr. Olasunkanmi Arowolo, built on "Transformation Tables" &ndash; small groups that meet weekly to grow in Attitude, Personal Growth, Priorities, Relationships, and Significance. Keep going beyond 40 days and earn a certificate signed by John Maxwell.</p>' +
    '<p style="margin:0 0 0;"><a href="https://olaarowolo.com/beyond-success" style="display:inline-block;background:#D97706;color:#000000;text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;padding:12px 20px;border-radius:12px;">Join the next cohort</a></p>');
  sendEmail_(to, 'Your daily 40 Days reminder', html,
    'Streak ' + streak + ', days done ' + daysDone + '/40. Continue: ' + link);
}

function emailMentorActivity_(mentorEmail, menteeName, day, answers, stats) {
  var link = webAppUrl_();
  var q1 = answers && answers.Q1 ? escapeHtml_(String(answers.Q1)) : '';
  var q2 = answers && answers.Q2 ? escapeHtml_(String(answers.Q2)) : '';
  var q3 = answers && answers.Q3 ? escapeHtml_(String(answers.Q3)) : '';
  var other = answers && answers.OtherReflections ? escapeHtml_(String(answers.OtherReflections)) : '';
  var preview = '';
  if (q1 || q2 || q3 || other) {
    preview += '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;">';
    if (q1) { preview += '<tr><td style="padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#0F172A;line-height:1.6;"><strong style="color:#D97706;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">Q1 &ndash; What is God saying?</strong><p style="margin:6px 0 0;white-space:pre-wrap;word-break:break-word;">' + q1 + '</p></td></tr>'; }
    if (q2) { preview += '<tr><td style="padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#0F172A;line-height:1.6;"><strong style="color:#059669;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">Q2 &ndash; How to apply today?</strong><p style="margin:6px 0 0;white-space:pre-wrap;word-break:break-word;">' + q2 + '</p></td></tr>'; }
    if (q3) { preview += '<tr><td style="padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#0F172A;line-height:1.6;"><strong style="color:#7C3AED;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">Q3 &ndash; Step for tomorrow?</strong><p style="margin:6px 0 0;white-space:pre-wrap;word-break:break-word;">' + q3 + '</p></td></tr>'; }
    if (other) { preview += '<tr><td style="padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#0F172A;line-height:1.6;"><strong style="color:#475569;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">Other reflections</strong><p style="margin:6px 0 0;white-space:pre-wrap;word-break:break-word;">' + other + '</p></td></tr>'; }
    preview += '</table>';
  }
  var statsHtml = '';
  if (stats) {
    var streakColor = stats.broken ? '#DC2626' : '#059669';
    statsHtml = '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 24px;">' +
      '<tr>' +
      '<td style="width:33.33%;padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;"><p style="margin:0 0 4px;font-size:12px;color:#475569;text-transform:uppercase;letter-spacing:0.5px;">Days done</p><p style="margin:0;font-size:20px;font-weight:700;color:#0F172A;">' + (stats.daysDone || 0) + '/40</p></td>' +
      '<td style="width:33.33%;padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;"><p style="margin:0 0 4px;font-size:12px;color:#475569;text-transform:uppercase;letter-spacing:0.5px;">Current streak</p><p style="margin:0;font-size:20px;font-weight:700;color:' + streakColor + ';">' + (stats.current || 0) + ' day' + ((stats.current || 0) !== 1 ? 's' : '') + '</p></td>' +
      '<td style="width:33.33%;padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;"><p style="margin:0 0 4px;font-size:12px;color:#475569;text-transform:uppercase;letter-spacing:0.5px;">Best streak</p><p style="margin:0;font-size:20px;font-weight:700;color:#D97706;">' + (stats.best || 0) + ' day' + ((stats.best || 0) !== 1 ? 's' : '') + '</p></td>' +
      '</tr>' +
      '</table>';
    if (stats.broken) {
      statsHtml += '<p style="margin:0 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#DC2626;font-weight:600;"><strong style="color:#DC2626;">&hearts; Streak alert:</strong> ' + escapeHtml_(menteeName) + "'s streak appears broken &ndash; consider reaching out to encourage them.</p>";
    }
  }
  var html = emailShell_('New reflection submitted', '' + escapeHtml_(menteeName) + '&rsquo;s Day ' + day,
    '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;"><strong style="color:#D97706;">' + escapeHtml_(menteeName) + '</strong> submitted their reflection for <strong style="color:#0F172A;">Day ' + day + '</strong>. Review it below and leave a comment.</p>' +
    statsHtml +
    preview +
    emailButton_(link, 'Review as mentor') +
    '<p style="margin:24px 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Keep going beyond 40 days</p>' +
    '<p style="margin:0 0 10px;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">Continue your growth with <strong style="color:#D97706;">Beyond Success</strong>, a 7-week leadership programme facilitated by Dr. Olasunkanmi Arowolo, built on "Transformation Tables" &ndash; small groups that meet weekly to grow in Attitude, Personal Growth, Priorities, Relationships, and Significance. Keep going beyond 40 days and earn a certificate signed by John Maxwell.</p>' +
    '<p style="margin:0 0 0;"><a href="https://olaarowolo.com/beyond-success" style="display:inline-block;background:#D97706;color:#000000;text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;padding:12px 20px;border-radius:12px;">Join the next cohort</a></p>');
  var textParts = [menteeName + ' submitted day ' + day + '.'];
  if (answers && answers.Q1) textParts.push('Q1 - What is God saying?\n' + String(answers.Q1));
  if (answers && answers.Q2) textParts.push('Q2 - How to apply today?\n' + String(answers.Q2));
  if (answers && answers.Q3) textParts.push('Q3 - Step for tomorrow?\n' + String(answers.Q3));
  if (answers && answers.OtherReflections) textParts.push('Other reflections\n' + String(answers.OtherReflections));
  textParts.push('Days done: ' + (stats ? stats.daysDone : 0) + '/40. Review: ' + link);
  sendEmail_(mentorEmail, 'Mentee activity: ' + escapeHtml_(menteeName) + ' day ' + day, html,
    textParts.join('\n\n'));
}

// Sent when 5 wrong PIN attempts lock the account, so the owner knows
// someone is trying to sign in as them and how to recover immediately.
function emailPinLocked_(to, name) {
  var who = name ? escapeHtml_(name) + ', s' : 'S';
  var html = emailShell_('Your account was locked', 'Too many failed PIN attempts',
    '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">' + who + 'omeone made too many failed sign-in attempts with your email, so the account is locked for 15 minutes.</p>' +
    '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;line-height:1.6;">If this was you, wait 15 minutes and try again. If it was not you, secure your account now with <strong style="color:#B45309;">Forgot PIN</strong> on the sign-in screen &ndash; a new temporary PIN will be emailed to you and the lockout is lifted.</p>' +
    emailButton_(webAppUrl_(), 'Go to sign in'));
  sendEmail_(to, 'Your 40 Days account was locked (15 min)', html, who + 'omeone made too many failed sign-in attempts with your email, so the account is locked for 15 minutes. If this was not you, use Forgot PIN on the sign-in screen to set a new PIN by email.');
}

function emailPinReset_(to, name, tempPin) {
  var who = name ? escapeHtml_(name) + ', t' : 'T';
  var html = emailShell_('Your temporary PIN', 'Use it to sign in',
    '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">' + who + 'his temporary PIN signs you in and becomes your new PIN.</p>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;"><tr><td style="padding:14px 28px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;font-size:26px;font-weight:700;letter-spacing:6px;color:#B45309;">' + escapeHtml_(tempPin) + '</td></tr></table>' +
    '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;line-height:1.6;">It expires in 15 minutes. If you did not request this, ignore this email &ndash; your current PIN still works until you sign in with the temporary one.</p>' +
    emailButton_(webAppUrl_(), 'Sign in with this PIN') +
    '<p style="margin:16px 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;">After signing in you can change your PIN any time in Settings.</p>');
  sendEmail_(to, 'Your 40 Days temporary PIN', html, who + 'his temporary PIN signs you in and becomes your new PIN: ' + tempPin + ' (expires in 15 minutes). If you did not request this, ignore this email.');
}

function emailMessage_(to, fromName, body) {
  var html = emailShell_('New message from ' + escapeHtml_(fromName), '',
    '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;white-space:pre-wrap;">' + escapeHtml_(body) + '</p>' +
    emailButton_(webAppUrl_(), 'Open tracker') +
    '<p style="margin:24px 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Keep going beyond 40 days</p>' +
    '<p style="margin:0 0 10px;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">Continue your growth with <strong style="color:#D97706;">Beyond Success</strong>, a 7-week leadership programme facilitated by Dr. Olasunkanmi Arowolo, built on "Transformation Tables" &ndash; small groups that meet weekly to grow in Attitude, Personal Growth, Priorities, Relationships, and Significance. Keep going beyond 40 days and earn a certificate signed by John Maxwell.</p>' +
    '<p style="margin:0 0 0;"><a href="https://olaarowolo.com/beyond-success" style="display:inline-block;background:#D97706;color:#000000;text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;padding:12px 20px;border-radius:12px;">Join the next cohort</a></p>');
  sendEmail_(to, 'New message from ' + escapeHtml_(fromName), html, escapeHtml_(fromName) + ': ' + body);
}

function emailWelcome_(to, name, mentorEmail) {
  var mentor = findMentorByEmail_(mentorEmail);
  var mentorName = mentor ? mentor.Name : mentorEmail;
  var appUrl = webAppUrl_();
  var ebook = 'https://drive.google.com/uc?export=download&id=1-pre0GELPsrp_YdGkNXZumKLqjW5RycS';
  var inner =
    '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">Hi ' + escapeHtml_(name) + ', welcome to the <strong style="color:#D97706;">40 Days Purpose Driven Life</strong> journey. Your private record is ready.</p>' +
    '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;"><strong style="color:#D97706;">What to download:</strong> the 40 Days ebook (PDF). Read the day&rsquo;s chapter, then come back and reflect.</p>' +
    '<p style="margin:0 0 20px;">' + emailButton_(ebook, 'Download the ebook (PDF)') + '</p>' +
    '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;"><strong style="color:#D97706;">How to sign in:</strong> open the tracker and sign in with <strong style="color:#0F172A;">' + escapeHtml_(to) + '</strong> and the PIN you just created.</p>' +
    '<p style="margin:0 0 20px;">' + emailButton_(appUrl, 'Open your tracker', false) + '</p>' +
    '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;"><strong style="color:#D97706;">Your mentor:</strong> ' + escapeHtml_(mentorName) + ' (' + escapeHtml_(mentorEmail) + '). They will see your reflections and can comment.</p>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;">' +
    '<tr><td style="padding:20px 18px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:14px;">' +
    '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Keep going beyond 40 days</p>' +
    '<p style="margin:0 0 10px;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">You have walked the 40-day journey. Now take it deeper with <strong style="color:#D97706;">Beyond Success</strong>, a 7-week leadership programme facilitated by Dr. Olasunkanmi Arowolo, built on "Transformation Tables" &ndash; small groups that meet weekly to grow in Attitude, Personal Growth, Priorities, Relationships, and Significance. Keep going beyond 40 days and earn a certificate signed by John Maxwell.</p>' +
    '<p style="margin:0 0 0;"><a href="https://olaarowolo.com/beyond-success" style="display:inline-block;background:#D97706;color:#000000;text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;padding:12px 20px;border-radius:12px;">Join the next cohort</a></p>' +
    '</td></tr>' +
    '</table>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;">' +
    '<tr><td style="padding:20px 18px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:14px;">' +
    '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Statement of expectations</p>' +
    '<ul style="margin:0;padding-left:18px;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">' +
    '<li style="margin-bottom:6px;">Set aside about 10&ndash;15 minutes each day for the full 40 days &ndash; consistency matters more than perfection.</li>' +
    '<li style="margin-bottom:6px;">Answer each day&rsquo;s three questions honestly and in your own words; your record is private to you and your mentor.</li>' +
    '<li style="margin-bottom:6px;">Keep your PIN safe and never share it. You are responsible for activity under your account.</li>' +
    '<li style="margin-bottom:6px;">Share on the Black Page only what you are comfortable making visible to the community.</li>' +
    '<li style="margin-bottom:6px;">Your mentor will review your reflections and may comment &ndash; engage respectfully and act on feedback.</li>' +
    '<li>If you must break the journey, restart it rather than skipping days silently.</li>' +
    '</ul>' +
    '</td></tr>' +
    '</table>' +
    '<p style="margin:0;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#6D28D9;text-align:center;line-height:1.5;">Each day: read the chapter, answer the three reflection questions, save, then share your &ldquo;step for tomorrow&rdquo; on the Black Page.</p>';
  sendEmail_(to, 'Welcome to 40 Days  –  your ebook & how to start',
    emailShell_('Welcome to 40 Days', 'Your journey begins now', inner),
    'Welcome ' + name + '. Download the ebook: ' + ebook + ' | Sign in: ' + appUrl + ' (email ' + to + ' + your PIN). Mentor: ' + mentorName + ' (' + mentorEmail + ').');
}

// ----------------------------- AUTH API -------------------------------------

function signUp(name, email, pin, inviteToken, startDate) {
  email = String(email || '').trim().toLowerCase();
  name = String(name || '').trim();
  validateNameEmail_(name, email);
  validatePin_(pin);

  var mentorEmail = CONFIG.DEFAULT_MENTOR;
  var resolvedStart = null;
  if (inviteToken) {
    var invite = findInvite_(inviteToken);
    if (!invite) throw new Error('Invite invalid or expired.');
    mentorEmail = invite.MentorEmail;
    if (invite.StartDate) resolvedStart = parseStartDate_(invite.StartDate);
  }
  if (!resolvedStart && startDate) resolvedStart = parseStartDate_(startDate);
  if (!resolvedStart) resolvedStart = new Date();
  if (findMentor_(mentorEmail) === null) {
    throw new Error('Assigned mentor not found. Contact your mentor.');
  }
  if (findMenteeByEmail_(email)) throw new Error('An account with this email already exists.');

  var cred = hashPin_(pin);
  var mentee = {
    MenteeId: newId_(), Name: name, Email: email,
    PinHash: cred.hash, Salt: cred.salt, MentorEmail: mentorEmail,
    StartDate: resolvedStart, CreatedAt: now_()
  };
  appendRow_('Mentees', mentee);
  if (inviteToken) markInviteUsed_(inviteToken);
  emailWelcome_(email, name, mentorEmail);
  return { token: issueSession_(email, 'mentee'), mentee: publicMentee_(mentee) };
}

function signIn(email, pin, rememberMe) {
  email = String(email || '').trim().toLowerCase();
  var row = findMenteeByEmail_(email);
  var role = 'mentee';
  var record = row;
  if (!record) {
    var m = findMentorByEmail_(email);
    if (!m) throw new Error('Invalid credentials.');
    record = m; role = 'mentor';
  }
  assertPinNotLocked_(role, email);
  var ttl = rememberMe ? CONFIG.REMEMBER_TTL_MS : CONFIG.SESSION_TTL_MS;
  // A pending emailed reset PIN signs in AND becomes the new PIN
  var reset = getPendingPinReset_(email);
  if (reset && reset.role === role && verifyPin_(pin, reset.salt, reset.hash)) {
    updateRow_(role === 'mentor' ? 'Mentors' : 'Mentees', 'Email', email, { PinHash: reset.hash, Salt: reset.salt });
    clearPendingPinReset_(email);
    clearPinFailures_(role, email);
    return { token: issueSession_(email, role, ttl), role: role, name: record.Name, resetPin: true };
  }
  if (!verifyPin_(pin, record.Salt, record.PinHash)) {
    var locked = recordPinFailure_(role, email);
    if (locked) emailPinLocked_(email, record.Name || '');
    throw new Error('Invalid credentials.');
  }
  clearPinFailures_(role, email);
  return { token: issueSession_(email, role, ttl), role: role, name: record.Name };
}

function requestMagicLink(email) {
  email = String(email || '').trim().toLowerCase();
  var token = newId_();
  appendRow_('Invites', {
    InviteId: newId_(), Token: token, Name: '', Email: email, MentorEmail: '',
    Type: 'magic', CreatedAt: now_(), ExpiresAt: new Date(Date.now() + CONFIG.MAGIC_TTL_MS), Used: 'no'
  });
  var link = webAppUrl_() + '?magic=' + token;
  emailLogin_(email, link);
  return 'Login link sent.';
}

function redeemMagicLink(token) {
  var invite = findInvite_(token);
  if (!invite || invite.Type !== 'magic') throw new Error('Invalid or expired link.');
  markInviteUsed_(token);
  var role = findMentorByEmail_(invite.Email) ? 'mentor' : 'mentee';
  return { token: issueSession_(invite.Email, role), role: role };
}

function inviteMentee(mentorToken, name, email, startDate) {
  var s = requireSession_(mentorToken, 'mentor');
  email = String(email || '').trim().toLowerCase();
  name = String(name || '').trim();
  validateNameEmail_(name, email);
  var mentor = findMentorByEmail_(s.email);
  if (!mentor) {
    var list = readAll_('Mentors');
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].Name || '').trim() === String(s.email || '').trim()) { mentor = list[i]; break; }
    }
  }
  var mentorEmail = mentor ? mentor.Email : s.email;
  var token = newId_();
  appendRow_('Invites', {
    InviteId: newId_(), Token: token, Name: name, Email: email, MentorEmail: mentorEmail,
    Type: 'mentee', StartDate: String(startDate || ''), CreatedAt: now_(), ExpiresAt: new Date(Date.now() + CONFIG.INVITE_TTL_MS), Used: 'no'
  });
  var link = webAppUrl_() + '?invite=' + token;
  emailInvite_(email, name, mentorEmail, link);
  return 'Invite sent to ' + email;
}

function redeemInvite(token) {
  var invite = findInvite_(token);
  if (!invite || invite.Type !== 'mentee') throw new Error('Invite invalid or expired.');
  return { name: invite.Name, email: invite.Email, mentorEmail: invite.MentorEmail, startDate: invite.StartDate || null };
}

function claimInvite(token) {
  try {
    var r = redeemInvite(token);
    return { ok: true, firstName: r.name, email: r.email, mentorEmail: r.mentorEmail, startDate: r.startDate };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function findInvite_(token) {
  var list = readAll_('Invites');
  for (var i = 0; i < list.length; i++) {
    if (list[i].Token === token) {
      if (list[i].Used === 'yes' || new Date(list[i].ExpiresAt).getTime() < Date.now()) return null;
      return list[i];
    }
  }
  return null;
}

function markInviteUsed_(token) { updateRow_('Invites', 'Token', token, { Used: 'yes' }); }

function listInvites(mentorToken) {
  var s = requireSession_(mentorToken, 'mentor');
  return readAll_('Invites').filter(function (i) { return String(i.MentorEmail||'').toLowerCase() === String(s.email||'').toLowerCase(); });
}

// ----------------------------- VALIDATION -----------------------------------

function validateNameEmail_(name, email) {
  if (!name || name.length < 2) throw new Error('Please enter your name.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Please enter a valid email.');
}

function validatePin_(pin) {
  pin = String(pin || '');
  if (!/^\d{4,6}$/.test(pin)) throw new Error('PIN must be 4-6 digits.');
}

function escapeHtml_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ----------------------------- MENTEE API -----------------------------------

function getMyRecord(token) {
  var s = requireSession_(token, 'mentee');
  var mentee = findMenteeByEmail_(s.email);
  if (!mentee) throw new Error('Mentee not found.');
  var responses = readAll_('Responses').filter(function (r) { return r.MenteeId === mentee.MenteeId; });
  var byDay = {};
  responses.forEach(function (r) { byDay[r.Day] = r; });
  var days = [];
  for (var d = 0; d <= CONFIG.JOURNEY_DAYS; d++) days.push(byDay[d] || null);
  var stats = computeStreaks_(mentee, byDay);
  return { mentee: publicMentee_(mentee), days: days, stats: stats };
}

function saveResponse(token, day, answers, otherReflections, remarks) {
  var s = requireSession_(token, 'mentee');
  var mentee = findMenteeByEmail_(s.email);
  day = parseInt(day, 10);
  if (!(day >= 0 && day <= CONFIG.JOURNEY_DAYS)) throw new Error('Invalid day.');
  answers = answers || {};
  var existing = readAll_('Responses').filter(function (r) {
    return r.MenteeId === mentee.MenteeId && parseInt(r.Day, 10) === day;
  })[0];
  var payload = {
    MenteeId: mentee.MenteeId, Day: day,
    Q1: String(answers.q1 || ''), Q2: String(answers.q2 || ''), Q3: String(answers.q3 || ''),
    OtherReflections: String(otherReflections || ''), Remarks: existing ? String(existing.Remarks || '') : String(remarks || ''),
    UpdatedAt: now_()
  };
  if (existing) {
    updateRow_('Responses', 'ResponseId', existing.ResponseId, payload);
  } else {
    payload.ResponseId = newId_();
    payload.SubmittedAt = now_();
    appendRow_('Responses', payload);
  }
  var byDay = {};
  readAll_('Responses').forEach(function (r) { if (r.MenteeId === mentee.MenteeId) byDay[r.Day] = r; });
  var stats = computeStreaks_(mentee, byDay);
  emailMentorActivity_(mentee.MentorEmail, mentee.Name, day, payload, stats);
  return { ok: true, stats: stats };
}

function restartJourney_(token) {
  var s = requireSession_(token, 'mentee');
  var mentee = findMenteeByEmail_(s.email);
  archiveResponses_(mentee.MenteeId);
  updateRow_('Mentees', 'MenteeId', mentee.MenteeId, { StartDate: now_() });
  return { ok: true };
}

// A mentee's history is never deleted. On restart, every response row is
// copied to the ResponsesArchive tab (tagged with AttemptNo and ArchivedAt),
// then removed from the active Responses tab so the new attempt starts clean.
function archiveResponses_(menteeId) {
  var responses = readAll_('Responses').filter(function (r) { return String(r.MenteeId) === String(menteeId); });
  if (!responses.length) return;
  var ss = ss_();
  var archive = ss.getSheetByName('ResponsesArchive');
  if (!archive) {
    archive = ss.insertSheet('ResponsesArchive');
    archive.getRange(1, 1, 1, HEADERS.ResponsesArchive.length).setValues([HEADERS.ResponsesArchive]).setFontWeight('bold');
    archive.setFrozenRows(1);
  }
  var attempt = 1;
  readAll_('ResponsesArchive').forEach(function (r) {
    if (String(r.MenteeId) === String(menteeId)) {
      var n = parseInt(r.AttemptNo, 10);
      if (n >= attempt) attempt = n + 1;
    }
  });
  var archivedAt = now_();
  var rows = responses.map(function (r) {
    return HEADERS.ResponsesArchive.map(function (h) {
      if (h === 'AttemptNo') return attempt;
      if (h === 'ArchivedAt') return archivedAt;
      return r[h];
    });
  });
  archive.getRange(archive.getLastRow() + 1, 1, rows.length, HEADERS.ResponsesArchive.length).setValues(rows);
  var sheet = sheet_('Responses');
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var idIdx = headers.indexOf('MenteeId');
  for (var i = values.length - 1; i >= 1; i--) {
    if (String(values[i][idIdx]) === String(menteeId)) sheet.deleteRow(i + 1);
  }
}

function shareBlackPage(token, text, day) {
  var s = requireSession_(token, 'mentee');
  var mentee = findMenteeByEmail_(s.email);
  text = String(text || '').trim();
  if (!text) throw new Error('Write something first.');
  appendRow_('BlackPage', {
    PostId: newId_(), MenteeId: mentee.MenteeId, AuthorName: mentee.Name,
    Day: parseInt(day, 10) || 0, Text: text, CreatedAt: now_()
  });
  return { ok: true };
}

function getBlackPage(token) {
  requireSession_(token);
  return readAll_('BlackPage')
    .sort(function (a, b) { return new Date(b.CreatedAt) - new Date(a.CreatedAt); })
    .map(function (p) {
      return { firstName: p.AuthorName || 'A traveler', day: p.Day || null, thirdQuestion: p.Text || '', createdAt: iso_(p.CreatedAt) };
    });
}

function computeStreaks_(mentee, byDay) {
  var daysDone = Object.keys(byDay).length;
  var best = 0, run = 0;
  for (var d = 0; d <= CONFIG.JOURNEY_DAYS; d++) {
    if (byDay[d]) { run++; best = Math.max(best, run); } else { run = 0; }
  }
  var start = parseStartDate_(mentee.StartDate);
  if (!start) start = new Date();
  start = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  var today = new Date();
  var dayMs = 86400000;
  var current = 0;
  for (var c = 0; c <= CONFIG.JOURNEY_DAYS; c++) {
    var dayDate = new Date(start.getTime() + c * dayMs);
    if (isSameDay_(dayDate, today) || dayDate < today) {
      if (byDay[c]) current++;
      else if (!isSameDay_(dayDate, today)) { current = 0; break; }
    }
  }
  var broken = isStreakBroken_(mentee, byDay);
  return { current: current, best: best, daysDone: daysDone, broken: broken };
}

function isStreakBroken_(mentee, byDay) {
  var start = parseStartDate_(mentee.StartDate);
  if (!start) start = new Date();
  start = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  var today = new Date();
  var dayMs = 86400000;
  for (var c = 0; c <= CONFIG.JOURNEY_DAYS; c++) {
    var dayDate = new Date(start.getTime() + c * dayMs);
    if (dayDate < today && !isSameDay_(dayDate, today) && !byDay[c]) return true;
  }
  return false;
}

function isSameDay_(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function currentDayFromStart_(mentee) {
  var start = parseStartDate_(mentee.StartDate);
  if (!start) start = new Date();
  // Normalize both dates to script-timezone midnight so the day count is
  // stable regardless of the time-of-day the mentee signed up.
  start = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  var today = new Date();
  today = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  var cd = Math.round((today.getTime() - start.getTime()) / 86400000);
  return Math.max(0, Math.min(CONFIG.JOURNEY_DAYS, cd));
}

function approvedBackdates_(menteeId) {
  var out = [];
  readAll_('BackdateApprovals').forEach(function (a) {
    if (String(a.MenteeId) === String(menteeId) && String(a.Used || '').toLowerCase() !== 'yes') {
      var d = parseInt(a.Day, 10);
      if (d >= 0 && d <= CONFIG.JOURNEY_DAYS) out.push(d);
    }
  });
  return out;
}

// ---- Post-submission approval (mentor approves a backdated day AFTER the
// mentee has submitted it). This is separate from BackdateApprovals, which is
// the pre-submission "you may fill this past day" permission. ----
function submissionApprovalsSheet_() {
  var ss = ss_();
  var s = ss.getSheetByName('SubmissionApprovals');
  if (!s) {
    s = ss.insertSheet('SubmissionApprovals');
    s.getRange(1, 1, 1, HEADERS.SubmissionApprovals.length).setValues([HEADERS.SubmissionApprovals]).setFontWeight('bold');
    s.setFrozenRows(1);
  }
  return s;
}

function submissionApprovals_() {
  submissionApprovalsSheet_(); // ensure the tab exists
  var values = sheet_('SubmissionApprovals').getDataRange().getValues();
  var headers = values.shift();
  return values.map(function (row) {
    var obj = {};
    headers.forEach(function (h, i) { obj[h] = row[i]; });
    return obj;
  });
}

// Days the mentee has submitted (completed) that are in the past, were filled
// via a consumed backdate approval, and still need the mentor's post-submission
// approval. Normal same-day submissions are never included.
function pendingSubmissionApprovals_(menteeId, currentDay, completedDays) {
  var approved = {};
  submissionApprovals_().forEach(function (a) {
    if (String(a.MenteeId) === String(menteeId) && String(a.Approved || '').toLowerCase() === 'yes') {
      approved[parseInt(a.Day, 10)] = true;
    }
  });
  var backdated = {};
  readAll_('BackdateApprovals').forEach(function (a) {
    if (String(a.MenteeId) === String(menteeId) && String(a.Used || '').toLowerCase() === 'yes') {
      backdated[parseInt(a.Day, 10)] = true;
    }
  });
  var out = [];
  Object.keys(completedDays || {}).forEach(function (k) {
    var d = parseInt(k, 10);
    if (d < currentDay && backdated[d] && !approved[d]) out.push(d);
  });
  return out.sort(function (a, b) { return a - b; });
}

function approveSubmission_(mentorToken, menteeId, day) {
  var s = requireSession_(mentorToken, 'mentor');
  var mentee = readAll_('Mentees').filter(function (m) { return m.MenteeId === menteeId; })[0];
  if (!mentee || String(mentee.MentorEmail || '').toLowerCase() !== String(s.email || '').toLowerCase()) throw new Error('Not authorized.');
  day = parseInt(day, 10);
  var currentDay = currentDayFromStart_(mentee);
  if (!(day >= 0 && day < currentDay)) throw new Error('Only submitted past days can be approved.');
  var submitted = readAll_('Responses').some(function (r) {
    return String(r.MenteeId) === String(menteeId) && parseInt(r.Day, 10) === day;
  });
  if (!submitted) throw new Error('No submission found for day ' + day + '.');
  submissionApprovalsSheet_(); // ensure the tab exists before writing
  var existing = submissionApprovals_().filter(function (a) {
    return String(a.MenteeId) === String(menteeId) && parseInt(a.Day, 10) === day;
  })[0];
  if (existing) {
    updateRow_('SubmissionApprovals', 'ApprovalId', existing.ApprovalId, { Approved: 'yes' });
  } else {
    appendRow_('SubmissionApprovals', {
      ApprovalId: newId_(), MenteeId: menteeId, MentorEmail: s.email,
      Day: day, CreatedAt: now_(), Approved: 'yes'
    });
  }
  notifyMentee(s.email, mentee.Email, menteeId, 'Your mentor approved your day ' + day + ' submission.', true);
  return { ok: true, day: day };
}

function publicMentee_(m) {
  return {
    MenteeId: m.MenteeId, Name: m.Name, Email: m.Email,
    MentorEmail: m.MentorEmail, StartDate: m.StartDate
  };
}

// ----------------------------- MENTOR API -----------------------------------

function getMentorDashboard(mentorToken) {
  var s = requireSession_(mentorToken, 'mentor');
  var mentees = readAll_('Mentees').filter(function (m) { return String(m.MentorEmail||'').toLowerCase() === String(s.email||'').toLowerCase(); });
  var responses = readAll_('Responses');
  return mentees.map(function (m) {
    var mine = responses.filter(function (r) { return r.MenteeId === m.MenteeId; });
    var byDay = {};
    mine.forEach(function (r) { byDay[r.Day] = r; });
    var stats = computeStreaks_(m, byDay);
    var lastActivity = null;
    mine.forEach(function (r) { var t = r.UpdatedAt || r.SubmittedAt; if (t && (!lastActivity || t > lastActivity)) lastActivity = t; });
    return { mentee: publicMentee_(m), stats: stats, lastActivity: iso_(lastActivity) };
  });
}

function getMenteeDetail(mentorToken, menteeId) {
  var s = requireSession_(mentorToken, 'mentor');
  var mentee = readAll_('Mentees').filter(function (m) { return m.MenteeId === menteeId; })[0];
  if (!mentee || String(mentee.MentorEmail||'').toLowerCase() !== String(s.email||'').toLowerCase()) throw new Error('Not authorized.');
  var responses = readAll_('Responses').filter(function (r) { return r.MenteeId === menteeId; });
  var comments = readAll_('MentorComments').filter(function (c) { return c.MenteeId === menteeId; });
  return { mentee: publicMentee_(mentee), responses: responses, comments: comments };
}

function addComment_(mentorToken, menteeId, day, text) {
  var s = requireSession_(mentorToken, 'mentor');
  var mentee = readAll_('Mentees').filter(function (m) { return m.MenteeId === menteeId; })[0];
  if (!mentee || String(mentee.MentorEmail||'').toLowerCase() !== String(s.email||'').toLowerCase()) throw new Error('Not authorized.');
  text = String(text || '').trim();
  if (!text) throw new Error('Comment cannot be empty.');
  var comment = {
    CommentId: newId_(), MenteeId: menteeId, MentorEmail: s.email,
    Day: parseInt(day, 10) || 0, Text: text, CreatedAt: now_()
  };
  appendRow_('MentorComments', comment);
  notifyMentee(s.email, mentee.Email, menteeId, 'Your mentor left a comment on day ' + (comment.Day || '-') + ': ' + text, true);
  return { ok: true, comment: comment };
}

function reassignMentee_(mentorToken, menteeId, newMentorEmail) {
  var s = requireSession_(mentorToken, 'mentor');
  var mentee = readAll_('Mentees').filter(function (m) { return m.MenteeId === menteeId; })[0];
  if (!mentee || String(mentee.MentorEmail||'').toLowerCase() !== String(s.email||'').toLowerCase()) throw new Error('Not authorized.');
  newMentorEmail = String(newMentorEmail || '').trim().toLowerCase();
  if (!findMentorByEmail_(newMentorEmail)) throw new Error('New mentor not found.');
  updateRow_('Mentees', 'MenteeId', menteeId, { MentorEmail: newMentorEmail });
  return { ok: true };
}

function approveBackdate_(mentorToken, menteeId, day) {
  var s = requireSession_(mentorToken, 'mentor');
  var mentee = readAll_('Mentees').filter(function (m) { return m.MenteeId === menteeId; })[0];
  if (!mentee || String(mentee.MentorEmail||'').toLowerCase() !== String(s.email||'').toLowerCase()) throw new Error('Not authorized.');
  day = parseInt(day, 10);
  if (!(day >= 0 && day <= CONFIG.JOURNEY_DAYS)) throw new Error('Invalid day.');
  var currentDay = currentDayFromStart_(mentee);
  if (day >= currentDay) throw new Error('Only past days can be approved for backdating.');
  var already = readAll_('BackdateApprovals').some(function (a) {
    return String(a.MenteeId) === String(menteeId) && parseInt(a.Day, 10) === day && String(a.Used || '').toLowerCase() !== 'yes';
  });
  if (already) throw new Error('Day ' + day + ' already has a pending approval.');
  var approval = {
    ApprovalId: newId_(), MenteeId: menteeId, MentorEmail: s.email,
    Day: day, CreatedAt: now_(), Used: 'no'
  };
  appendRow_('BackdateApprovals', approval);
  notifyMentee(s.email, mentee.Email, menteeId, 'Your mentor approved backdating day ' + day + '. Fill it before it is used.', true);
  return { ok: true, approval: approval };
}

function setStartDate_(mentorToken, menteeId, startDate) {
  var s = requireSession_(mentorToken, 'mentor');
  var mentee = readAll_('Mentees').filter(function (m) { return m.MenteeId === menteeId; })[0];
  if (!mentee || String(mentee.MentorEmail||'').toLowerCase() !== String(s.email||'').toLowerCase()) throw new Error('Not authorized.');
  var parsed = parseStartDate_(startDate);
  if (!parsed) throw new Error('Invalid start date.');
  parsed.setHours(0,0,0,0);
  updateRow_('Mentees', 'MenteeId', menteeId, { StartDate: parsed });
  notifyMentee(s.email, mentee.Email, menteeId, 'Your mentor set your journey start date to ' + parsed.toDateString() + '.', true);
  return { ok: true, startDate: parsed };
}

// ----------------------------- TWO-WAY MESSAGES -----------------------------

function notifyMentee(fromEmail, toEmail, menteeId, body, alreadySent) {
  var msg = {
    MessageId: newId_(), FromEmail: fromEmail, ToEmail: toEmail,
    MenteeId: menteeId || '', Body: String(body || ''), CreatedAt: now_(), Read: 'no'
  };
  appendRow_('Messages', msg);
  if (!alreadySent) {
    var fromName = fromEmail;
    var m = findMentorByEmail_(fromEmail); if (m) fromName = m.Name;
    emailMessage_(toEmail, fromName, msg.Body);
  }
  return { ok: true };
}

function sendMessageToMentor(token, body) {
  var s = requireSession_(token, 'mentee');
  var mentee = findMenteeByEmail_(s.email);
  body = String(body || '').trim();
  if (!body) throw new Error('Message cannot be empty.');
  var msg = {
    MessageId: newId_(), FromEmail: s.email, ToEmail: mentee.MentorEmail,
    MenteeId: mentee.MenteeId, Body: body, CreatedAt: now_(), Read: 'no'
  };
  appendRow_('Messages', msg);
  emailMessage_(mentee.MentorEmail, mentee.Name, body);
  return { ok: true };
}

function getMessages(token) {
  var s = requireSession_(token);
  return readAll_('Messages').filter(function (m) {
    return m.FromEmail === s.email || m.ToEmail === s.email;
  }).sort(function (a, b) { return new Date(b.CreatedAt) - new Date(a.CreatedAt); });
}

function markMessagesRead(token) {
  var s = requireSession_(token);
  var sheet = sheet_('Messages');
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var toIdx = headers.indexOf('ToEmail');
  var readIdx = headers.indexOf('Read');
  for (var i = 1; i < values.length; i++) {
    if (values[i][toIdx] === s.email && values[i][readIdx] !== 'yes') {
      values[i][readIdx] = 'yes';
      sheet.getRange(i + 1, 1, 1, headers.length).setValues([values[i]]);
    }
  }
  return { ok: true };
}

// ----------------------------- REMINDERS / TRIGGERS -------------------------

function sendDailyReminders() {
  var url = webAppUrl_();
  readAll_('Mentees').forEach(function (m) {
    var responses = readAll_('Responses').filter(function (r) { return r.MenteeId === m.MenteeId; });
    var byDay = {};
    responses.forEach(function (r) { byDay[r.Day] = r; });
    var stats = computeStreaks_(m, byDay);
    if (stats.broken) return;
    var token = newId_();
    appendRow_('Invites', {
      InviteId: newId_(), Token: token, Name: '', Email: m.Email, MentorEmail: '',
      Type: 'magic', CreatedAt: now_(), ExpiresAt: new Date(Date.now() + CONFIG.MAGIC_TTL_MS), Used: 'no'
    });
    emailReminder_(m.Email, m.Name, stats.current, stats.daysDone, url + '?magic=' + token);
  });
}

// Escalating recovery reminders for mentees whose streak is already broken.
// Scheduled at 18:00 (6h), 21:00 (3h) and 23:00 (1h) before end of day.
function emailStreakBroken_(to, name, daysDone, link, hoursLeft) {
  var countdown = '';
  var title, subtitle, body, subject, text;
  if (hoursLeft) {
    var label = hoursLeft === 1 ? '1 hour' : hoursLeft + ' hours';
    countdown = '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:15px;color:#DC2626;font-weight:600;line-height:1.6;">\u23F1 Only ' + label + ' left today to keep your streak going before it locks (or ask your mentor to approve backdating for an extenuating circumstance).</p>';
    title = 'Keep your streak going, ' + name;
    subtitle = 'Do not let your streak break';
    body = '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">You have <strong style="color:#059669;">' + daysDone + ' days done</strong> so far. <strong style="color:#DC2626;">Do not let your streak break</strong> &ndash; keep going today and stay on track.</p>' +
      countdown +
      '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;line-height:1.6;">Days done: <strong>' + daysDone + '/40</strong>. A fresh start is one click away.</p>';
    subject = 'Keep your 40 Days streak going';
    text = 'Days done ' + daysDone + '/40. Continue: ' + link;
  } else {
    title = 'Your streak was broken, ' + name;
    subtitle = 'It is not the end of the work';
    body = '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">Your <strong style="color:#DC2626;">' + daysDone + '-day streak was broken</strong> because a day was missed. <strong>It is not the end of the work</strong> &ndash; you can restart your journey today, or discuss an extenuating circumstance with your mentor for backdate approval.</p>' +
      '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;line-height:1.6;">Days done so far: <strong>' + daysDone + '/40</strong>. A fresh start is one click away.</p>';
    subject = 'Your 40 Days streak was broken';
    text = 'Your streak was broken (' + daysDone + ' days done). Restart or discuss an extenuating circumstance with your mentor: ' + link;
  }
  var html = emailShell_(title, subtitle,
    body +
    emailButton_(link, hoursLeft ? 'Continue today' : 'Restart today') +
    '<p style="margin:24px 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Keep going beyond 40 days</p>' +
    '<p style="margin:0 0 0;"><a href="https://olaarowolo.com/beyond-success" style="display:inline-block;background:#D97706;color:#000000;text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;padding:12px 20px;border-radius:12px;">Join the next cohort</a></p>');
  sendEmail_(to, subject, html, text);
}

function sendBrokenStreakReminder6h() { sendBrokenStreakReminders_(6); }
function sendBrokenStreakReminder3h() { sendBrokenStreakReminders_(3); }
function sendStreakBrokenNotification() {
  var url = webAppUrl_();
  readAll_('Mentees').forEach(function (m) {
    var responses = readAll_('Responses').filter(function (r) { return r.MenteeId === m.MenteeId; });
    var byDay = {};
    responses.forEach(function (r) { byDay[r.Day] = r; });
    var stats = computeStreaks_(m, byDay);
    if (!stats.broken) return;
    var token = newId_();
    appendRow_('Invites', {
      InviteId: newId_(), Token: token, Name: '', Email: m.Email, MentorEmail: '',
      Type: 'magic', CreatedAt: now_(), ExpiresAt: new Date(Date.now() + CONFIG.MAGIC_TTL_MS), Used: 'no'
    });
    emailStreakBroken_(m.Email, m.Name, stats.daysDone, url + '?magic=' + token);
  });
}

function sendBrokenStreakReminders_(hoursLeft) {
  var url = webAppUrl_();
  readAll_('Mentees').forEach(function (m) {
    var responses = readAll_('Responses').filter(function (r) { return r.MenteeId === m.MenteeId; });
    var byDay = {};
    responses.forEach(function (r) { byDay[r.Day] = r; });
    var stats = computeStreaks_(m, byDay);
    if (!stats.broken) return;
    var token = newId_();
    appendRow_('Invites', {
      InviteId: newId_(), Token: token, Name: '', Email: m.Email, MentorEmail: '',
      Type: 'magic', CreatedAt: now_(), ExpiresAt: new Date(Date.now() + CONFIG.MAGIC_TTL_MS), Used: 'no'
    });
    emailStreakBroken_(m.Email, m.Name, stats.daysDone, url + '?magic=' + token, hoursLeft);
  });
}

// ----------------------------- LOOKUPS --------------------------------------

function findMenteeByEmail_(email) {
  email = String(email || '').trim().toLowerCase();
  var list = readAll_('Mentees');
  for (var i = 0; i < list.length; i++) if (String(list[i].Email || '').trim().toLowerCase() === email) return list[i];
  return null;
}

function findMentorByEmail_(email) {
  email = String(email || '').trim().toLowerCase();
  var list = readAll_('Mentors');
  for (var i = 0; i < list.length; i++) if (String(list[i].Email || '').trim().toLowerCase() === email) return list[i];
  return null;
}

function findMentor_(email) { return findMentorByEmail_(email); }

function upsertMentor_(name, email, pin) {
  email = email.toLowerCase();
  var cred = hashPin_(pin);
  var existing = findMentorByEmail_(email);
  if (existing) {
    updateRow_('Mentors', 'MentorId', existing.MentorId, { Name: name, PinHash: cred.hash, Salt: cred.salt });
  } else {
    appendRow_('Mentors', {
      MentorId: newId_(), Name: name, Email: email,
      PinHash: cred.hash, Salt: cred.salt, CreatedAt: now_()
    });
  }
}

function upsertMentee_(name, email, pin, mentorEmail, start) {
  email = email.toLowerCase();
  if (findMenteeByEmail_(email)) return;
  var cred = hashPin_(pin);
  appendRow_('Mentees', {
    MenteeId: newId_(), Name: name, Email: email,
    PinHash: cred.hash, Salt: cred.salt, MentorEmail: mentorEmail,
    StartDate: start || now_(), CreatedAt: now_()
  });
}
// ============================================================================
// COMPATIBILITY API LAYER
// Adapters that expose the exact method names / argument shapes / return
// objects that index.html (google.script.run) expects. Each returns a plain
// { ok:true, ... } or { ok:false, error } object instead of throwing.
// ============================================================================

function feErr_(e) {
  var m = (e && e.message) ? e.message : String(e);
  return m;
}

function feResponse_(r) {
  if (!r) return null;
  return {
    day: parseInt(r.Day, 10),
    whatIsGodSaying: r.Q1 || '',
    howToApply: r.Q2 || '',
    stepTomorrow: r.Q3 || '',
    otherReflections: r.OtherReflections || '',
    remarks: r.Remarks || '',
    submittedAt: iso_(r.SubmittedAt),
    updatedAt: iso_(r.UpdatedAt)
  };
}

function feCalendarStats_(responses) {
  var set = {};
  (responses || []).forEach(function (r) {
    if (r && r.SubmittedAt) {
      var d = new Date(r.SubmittedAt);
      if (!isNaN(d.getTime())) set[feKey_(d)] = true;
    }
  });
  var keys = Object.keys(set).sort();
  var longest = 0, run = 0, prev = null;
  keys.forEach(function (k) {
    if (prev && (feMs_(k) - feMs_(prev)) === 86400000) run++; else run = 1;
    if (run > longest) longest = run;
    prev = k;
  });
  var now = new Date(), todayKey = feKey_(now), current = 0;
  var cursor = set[todayKey] ? now : new Date(now.getTime() - 86400000);
  if (set[feKey_(cursor)]) {
    current = 1;
    var c = new Date(cursor.getTime() - 86400000);
    while (set[feKey_(c)]) { current++; c = new Date(c.getTime() - 86400000); }
  }
  var lastKey = keys.length ? keys[keys.length - 1] : null;
  return { current: current, longest: longest, lastKey: lastKey, todayKey: todayKey };
}

function feKey_(d) {
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}
function feMs_(k) {
  var p = String(k).split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getTime();
}

// ---- Mentee auth ----
function createMentee(p) {
  try {
    p = p || {};
    var r = signUp(p.firstName, p.email, p.pin, p.inviteToken, p.startDate);
    return { ok: true, menteeId: r.mentee.MenteeId, firstName: p.firstName, email: (p.email || '').trim().toLowerCase(), role: 'mentee', token: r.token };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function loginWithPin(p) {
  try {
    p = p || {};
    var r = signIn(p.email, p.pin, p.rememberMe);
    return { ok: true, role: r.role, token: r.token, firstName: r.name || '', email: String(p.email || '').trim().toLowerCase(), resetPin: !!r.resetPin };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function verifyPin(p) {
  try {
    p = p || {};
    var email = String(p.email || '').trim().toLowerCase();
    var rec = (p.role === 'mentor') ? findMentorByEmail_(email) : findMenteeByEmail_(email);
    if (!rec) return { ok: false, error: 'Account not found.' };
    if (!verifyPin_(String(p.pin || ''), rec.Salt, rec.PinHash)) return { ok: false, error: 'Incorrect PIN.' };
    return { ok: true, id: rec.MenteeId || rec.MentorId, firstName: rec.Name || '', email: email };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function changePin(p) {
  try {
    p = p || {};
    var s = requireSession_(p.token, p.role);
    var email = String(p.email || '').trim().toLowerCase();
    var rec = (p.role === 'mentor') ? findMentorByEmail_(email) : findMenteeByEmail_(email);
    if (!rec) return { ok: false, error: 'Account not found.' };
    if (!verifyPin_(String(p.oldPin || ''), rec.Salt, rec.PinHash)) return { ok: false, error: 'Incorrect PIN.' };
    validatePin_(p.newPin);
    var cred = hashPin_(String(p.newPin));
    if (rec.MentorId) updateRow_('Mentors', 'MentorId', rec.MentorId, { PinHash: cred.hash, Salt: cred.salt });
    else updateRow_('Mentees', 'MenteeId', rec.MenteeId, { PinHash: cred.hash, Salt: cred.salt });
    return { ok: true };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function requestLogin(p) {
  try {
    p = p || {};
    var email = String(p.email || '').trim().toLowerCase();
    var token = newId_();
    appendRow_('Invites', {
      InviteId: newId_(), Token: token, Name: '', Email: email, MentorEmail: '',
      Type: 'magic', CreatedAt: now_(), ExpiresAt: new Date(Date.now() + CONFIG.MAGIC_TTL_MS), Used: 'no'
    });
    var link = webAppUrl_() + '?magic=' + token;
    emailLogin_(email, link);
    return { ok: true, previewLink: '?magic=' + token };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function claimLogin(token) {
  try {
    var inv = findInvite_(token);
    if (!inv || inv.Type !== 'magic') return { ok: false, error: 'This login link is invalid or has expired.' };
    markInviteUsed_(token);
    var role = findMentorByEmail_(inv.Email) ? 'mentor' : 'mentee';
    var rec = role === 'mentor' ? findMentorByEmail_(inv.Email) : findMenteeByEmail_(inv.Email);
    return { ok: true, role: role, token: issueSession_(inv.Email, role), email: inv.Email, firstName: rec ? rec.Name : '' };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

// ---- PIN reset: emails a temporary PIN that becomes the new PIN on first sign-in ----
function requestPinReset(p) {
  try {
    p = p || {};
    var email = String(p.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'Enter a valid email.' };
    var rec = findMenteeByEmail_(email);
    var role = 'mentee';
    if (!rec) { rec = findMentorByEmail_(email); role = 'mentor'; }
    if (rec) {
      var tempPin = String(Math.floor(100000 + Math.random() * 900000));
      var cred = hashPin_(tempPin);
      setPendingPinReset_(email, { hash: cred.hash, salt: cred.salt, exp: Date.now() + CONFIG.PINRESET_TTL_MS, role: role });
      // Clear any lockout so the emailed PIN is immediately usable
      clearPinFailures_(role, email);
      emailPinReset_(email, rec.Name || '', tempPin);
    }
    // Same reply whether or not the account exists, so emails can't be probed
    return { ok: true, message: 'If an account exists for this email, a temporary PIN has been sent. It expires in 15 minutes and becomes your new PIN when you sign in with it.' };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function signOut(token) {
  try { if (token) revokeToken_(token); } catch (e) {}
  return { ok: true };
}

// ---- Mentor invites ----
function createInvite(p) {
  try {
    p = p || {};
    var s = requireSession_(p.token, 'mentor');
    var email = String(p.email || '').trim().toLowerCase();
    var name = String(p.firstName || '').trim();
    validateNameEmail_(name, email);
    var token = newId_();
    appendRow_('Invites', {
      InviteId: newId_(), Token: token, Name: name, Email: email, MentorEmail: s.email,
      Type: 'mentee', StartDate: String(p.startDate || ''), CreatedAt: now_(), ExpiresAt: new Date(Date.now() + CONFIG.INVITE_TTL_MS), Used: 'no'
    });
    var link = webAppUrl_() + '?invite=' + token;
    emailInvite_(email, name, s.email, link);
    return { ok: true, email: email, previewLink: '?invite=' + token };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function claimInvite(token) {
  try {
    var inv = findInvite_(token);
    if (!inv || inv.Type !== 'mentee') return { ok: false, error: 'This invite link is invalid or has expired.' };
    return { ok: true, firstName: inv.Name, email: inv.Email, mentorEmail: inv.MentorEmail, startDate: inv.StartDate || null };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

// ---- Mentee data ----
function getMenteeProgress(token) {
  try {
    var s = requireSession_(token, 'mentee');
    var mentee = findMenteeByEmail_(s.email);
    if (!mentee) return { ok: false, error: 'Mentee not found.' };
    var responses = readAll_('Responses').filter(function (r) { return r.MenteeId === mentee.MenteeId; });
    var byDay = {}; responses.forEach(function (r) { byDay[parseInt(r.Day, 10)] = r; });
    var completed = {}; Object.keys(byDay).forEach(function (d) { completed[d] = true; });
    var count = Object.keys(completed).length;
    var current = currentDayFromStart_(mentee);
    var stats = computeStreaks_(mentee, byDay);
    var cal = feCalendarStats_(responses);
    var mentor = findMentorByEmail_(mentee.MentorEmail);
    return {
      ok: true, total: CONFIG.JOURNEY_DAYS, completed: completed, completedCount: count, currentDay: current,
      currentStreak: stats.current, longestStreak: stats.best,
      calendarStreak: cal.current, bestCalendarStreak: cal.longest,
      lastSubmitDate: cal.lastKey, submittedToday: cal.lastKey === cal.todayKey,
      streakBroken: stats.broken, firstName: mentee.Name, email: mentee.Email,
      mentorEmail: mentee.MentorEmail, mentorName: mentor ? mentor.Name : '',
      approvedBackdates: approvedBackdates_(mentee.MenteeId),
      awaitingApproval: pendingSubmissionApprovals_(mentee.MenteeId, current, completed)
    };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function getMenteeDay(token, day) {
  try {
    var s = requireSession_(token, 'mentee');
    var mentee = findMenteeByEmail_(s.email);
    var rows = readAll_('Responses').filter(function (r) { return r.MenteeId === mentee.MenteeId && parseInt(r.Day, 10) === parseInt(day, 10); });
    var comments = readAll_('MentorComments').filter(function (c) { return c.MenteeId === mentee.MenteeId && parseInt(c.Day, 10) === parseInt(day, 10); });
    return {
      ok: true, day: parseInt(day, 10),
      response: rows[0] ? feResponse_(rows[0]) : null,
      comments: comments.map(function (c) { return { comment: c.Text, createdAt: iso_(c.CreatedAt) }; })
    };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function saveMenteeDay(token, payload) {
  try {
    var s = requireSession_(token, 'mentee');
    var mentee = findMenteeByEmail_(s.email);
    payload = payload || {};
    var day = parseInt(payload.day, 10);
    if (!(day >= 0 && day <= CONFIG.JOURNEY_DAYS)) throw new Error('Invalid day.');
    var currentDay = currentDayFromStart_(mentee);
    if (day > currentDay) throw new Error('You can only fill today\'s day (' + currentDay + ').');
    var existingRows = readAll_('Responses').filter(function (r) { return r.MenteeId === mentee.MenteeId && parseInt(r.Day, 10) === day; });
    if (existingRows[0]) throw new Error('Day ' + day + ' is already submitted and can no longer be edited.');
    // Backdate approval is consumed once, inside saveResponse() below. Do not
    // consume it here as well — doing so made every backdated submission fail
    // and forced the mentor to approve the same day over and over.
    var answers = { q1: payload.whatIsGodSaying, q2: payload.howToApply, q3: payload.stepTomorrow };
    saveResponse(token, day, answers, payload.otherReflections, payload.remarks);
    var rows = readAll_('Responses').filter(function (r) { return r.MenteeId === mentee.MenteeId && parseInt(r.Day, 10) === day; });
    var r = rows[0];
    return { ok: true, day: day, submittedAt: r ? iso_(r.SubmittedAt) : null, updatedAt: r ? iso_(r.UpdatedAt) : null };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function saveMentorRemark(token, payload) {
  try {
    var s = requireSession_(token, 'mentor');
    payload = payload || {};
    var mentee = readAll_('Mentees').filter(function (m) { return m.MenteeId === payload.menteeId; })[0];
    if (!mentee || String(mentee.MentorEmail||'').toLowerCase() !== String(s.email||'').toLowerCase()) throw new Error('Not authorized.');
    var day = parseInt(payload.day, 10);
    var rows = readAll_('Responses').filter(function (r) { return r.MenteeId === payload.menteeId && parseInt(r.Day, 10) === day; });
    if (!rows[0]) throw new Error('No reflection found for this day.');
    updateRow_('Responses', 'ResponseId', rows[0].ResponseId, { Remarks: String(payload.remarks || '') });
    return { ok: true };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function shareMenteeBlackPage(token, payload) {
  try {
    requireSession_(token, 'mentee');
    payload = payload || {};
    shareBlackPage(token, payload.thirdQuestion, payload.day);
    return { ok: true };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function restartJourney(token) {
  try { restartJourney_(token); return { ok: true }; }
  catch (e) { return { ok: false, error: feErr_(e) }; }
}

// ---- Mentor data ----
// Bulk mentor activity: one pass over Responses instead of one read per mentee.
function getMentorActivity(token) {
  try {
    var s = requireSession_(token, 'mentor');
    var mine = readAll_('Mentees').filter(function (m) {
      return String(m.MentorEmail || '').toLowerCase() === String(s.email || '').toLowerCase();
    });
    var names = {};
    mine.forEach(function (m) { names[m.MenteeId] = m.Name; });
    var responses = readAll_('Responses').filter(function (r) {
      return Object.prototype.hasOwnProperty.call(names, String(r.MenteeId));
    });
    return {
      ok: true,
      activity: responses.map(function (r) {
        return {
          menteeId: r.MenteeId, firstName: names[r.MenteeId], day: parseInt(r.Day, 10),
          stepTomorrow: r.Q3 || '', submittedAt: iso_(r.SubmittedAt), updatedAt: iso_(r.UpdatedAt)
        };
      })
    };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

// Inbox for the signed-in user (mentee or mentor): Messages addressed to them.
// Fetching marks them as read.
function getMessages(token) {
  try {
    var s = requireSession_(token);
    var msgs = readAll_('Messages').filter(function (m) {
      return String(m.ToEmail || '').toLowerCase() === String(s.email || '').toLowerCase();
    });
    msgs.forEach(function (m) {
      if (String(m.Read || '').toLowerCase() !== 'yes') {
        updateRow_('Messages', 'MessageId', m.MessageId, { Read: 'yes' });
      }
    });
    return {
      ok: true,
      messages: msgs.map(function (m) {
        return {
          id: m.MessageId, from: m.FromEmail, body: m.Body,
          createdAt: iso_(m.CreatedAt), read: String(m.Read || '').toLowerCase() === 'yes'
        };
      }).reverse()
    };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function listMentees(token) {
  try {
    requireSession_(token, 'mentor');
    var list = getMentorDashboard(token);
    return {
      ok: true,
      mentees: list.map(function (x) {
        return {
          menteeId: x.mentee.MenteeId, firstName: x.mentee.Name, email: x.mentee.Email,
          mentorEmail: x.mentee.MentorEmail, createdAt: iso_(x.mentee.CreatedAt), lastAccessAt: x.lastActivity || null,
          daysDone: x.stats.daysDone, currentStreak: x.stats.current, longestStreak: x.stats.best, currentDay: currentDayFromStart_(x.mentee)
        };
      })
    };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function getMenteeRecord(token, menteeId) {
  try {
    requireSession_(token, 'mentor');
    var d = getMenteeDetail(token, menteeId);
    var byDay = {}; d.responses.forEach(function (r) { byDay[parseInt(r.Day, 10)] = r; });
    var completed = {}; Object.keys(byDay).forEach(function (k) { completed[k] = true; });
    var stats = computeStreaks_(d.mentee, byDay);
    var lastActivity = null;
    d.responses.forEach(function (r) { var t = r.UpdatedAt || r.SubmittedAt; if (t && (!lastActivity || t > lastActivity)) lastActivity = t; });
    var currentDay = currentDayFromStart_(d.mentee);
    return {
      ok: true,
      mentee: {
        menteeId: d.mentee.MenteeId, firstName: d.mentee.Name, email: d.mentee.Email,
        mentorEmail: d.mentee.MentorEmail, createdAt: iso_(d.mentee.CreatedAt), lastAccessAt: iso_(lastActivity),
        startDate: iso_(d.mentee.StartDate)
      },
      responses: d.responses.map(feResponse_),
      comments: d.comments.map(function (c) { return { day: parseInt(c.Day, 10), comment: c.Text, createdAt: iso_(c.CreatedAt) }; }),
      progress: {
        completed: completed, completedCount: Object.keys(completed).length,
        currentDay: currentDay,
        currentStreak: stats.current, longestStreak: stats.best,
        approvedBackdates: approvedBackdates_(d.mentee.MenteeId),
        awaitingApproval: pendingSubmissionApprovals_(d.mentee.MenteeId, currentDay, completed)
      }
    };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function addComment(token, payload) {
  try {
    payload = payload || {};
    var r = addComment_(token, payload.menteeId, payload.day, payload.comment);
    return { ok: true, comment: r.comment };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function reassignMentee(token, payload) {
  try {
    payload = payload || {};
    reassignMentee_(token, payload.menteeId, payload.mentorEmail);
    return { ok: true, mentorEmail: String(payload.mentorEmail || '').trim().toLowerCase() };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function approveBackdate(token, payload) {
  try {
    payload = payload || {};
    approveBackdate_(token, payload.menteeId, payload.day);
    return { ok: true };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function approveSubmission(token, payload) {
  try {
    payload = payload || {};
    var r = approveSubmission_(token, payload.menteeId, payload.day);
    return { ok: true, day: r.day };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function setStartDate(token, payload) {
  try {
    payload = payload || {};
    var r = setStartDate_(token, payload.menteeId, payload.startDate);
    return { ok: true, startDate: r.startDate };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

// ---- Misc ----
function listMentors(token) {
  try {
    requireSession_(token);
    return {
      ok: true,
      mentors: readAll_('Mentors').map(function (m) { return { mentorId: m.MentorId, firstName: m.Name, email: m.Email }; })
    };
  } catch (e) { return { ok: false, error: feErr_(e) }; }
}

function buildInfo() {
  try {
    var v = PropertiesService.getScriptProperties().getProperty('APP_VERSION') || 'dev';
    return { version: v, mentorCount: readAll_('Mentors').length };
  }
  catch (e) { return { version: 'dev' }; }
}

function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('40 Days Purpose Driven Life')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .setSandboxMode(HtmlService.SandboxMode.IFRAME);
}

function repairMenteeMentorEmails() {
  var mentees = readAll_('Mentees');
  var fixed = 0;
  mentees.forEach(function (m) {
    var me = String(m.MentorEmail || '').trim();
    if (me.indexOf('@') === -1) {
      updateRow_('Mentees', 'MenteeId', m.MenteeId, { MentorEmail: CONFIG.DEFAULT_MENTOR });
      fixed++;
    }
  });
  return 'Fixed ' + fixed + ' mentee(s).';
}

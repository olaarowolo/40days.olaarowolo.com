// Main application entry point
// This composes all components together into the full 40 Days Tracker app

import { AuthComponent } from './components.js';
import { TopbarComponent } from './components.js';
import { HeroComponent } from './components.js';
import { ReflectionFormComponent } from './components.js';
import { DayNavComponent } from './components.js';
import { BlackPageComponent } from './components.js';
import { CTAComponent } from './components.js';
import { MentorDashboardComponent } from './components.js';
import { getModal } from './components.js';
import { getToast } from './components.js';
import { api, TOTAL_DAYS, session, persistSession, clearSession, readHashSession, formatDateTime } from './api.js';

// Global instances
const modal = getModal();
const toast = getToast();

// Component instances (initialized after DOM load)
let auth, topbar, hero, reflectionForm, dayNav, blackPage, cta, mentorDashboard;

// View management
function showView(view) {
  document.getElementById('authViewContainer').hidden = view !== 'auth';
  document.getElementById('menteeViewContainer').hidden = view !== 'mentee';
  document.getElementById('mentorViewContainer').hidden = view !== 'mentor';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Mentee state
let mstate = {
  day: 1,
  completed: {},
  posts: [],
  currentStreak: 0,
  longestStreak: 0,
  lastSaved: null,
  restarted: false
};

async function initApp() {
  // Initialize components
  auth = new AuthComponent('#authViewContainer');
  topbar = new TopbarComponent('#topbarContainer');
  hero = new HeroComponent('#heroContainer');
  reflectionForm = new ReflectionFormComponent('#reflectionFormContainer');
  dayNav = new DayNavComponent('#dayNavContainer');
  blackPage = new BlackPageComponent('#blackPageContainer');
  cta = new CTAComponent('#ctaContainer');
  mentorDashboard = new MentorDashboardComponent('#mentorViewContainer');

  // Auth callbacks
  auth.onSignIn(handleMenteeSignIn);
  auth.onSignUp(handleMenteeSignUp);
  auth.onMagicLink(handleMenteeMagicLink);
  auth.onMentorSignIn(handleMentorSignIn);
  auth.onMentorMagicLink(handleMentorMagicLink);

  // Mentee callbacks
  reflectionForm.onSave(handleSaveReflection);
  reflectionForm.onShare(handleShareToBlackPage);
  reflectionForm.onPrevDay(day => loadDay(day));
  reflectionForm.onNextDay(day => loadDay(day));

  dayNav.onDayClick(day => loadDay(day));

  // Mentor callbacks
  mentorDashboard.onInvite(handleInviteMentee);
  mentorDashboard.onRefresh(() => loadMenteeList());
  mentorDashboard.onBackToList(() => mentorDashboard.showList());
  mentorDashboard.onReassign(handleReassignMentee);
  mentorDashboard.onAddComment(handleAddMentorComment);
  mentorDashboard.onSignOut(handleSignOut);

  topbar.onSignOut(handleSignOut);

  // Check for invite/login tokens in URL
  await handleUrlTokens();

  // Try to resume session
  tryResumeSession();
}

// Auth handlers
async function handleMenteeSignIn({ email, pin }) {
  toast.show('Signing in...');
  const res = await api.loginWithPin({ role: 'mentee', email, pin });
  if (!res.ok) {
    auth.showError('pinLoginErr', res.error || 'Could not sign in.');
    return;
  }
  enterMentee(res);
}

async function handleMenteeSignUp({ firstName, email, pin }) {
  const res = await api.createMentee({ firstName, email, pin });
  if (!res.ok) {
    auth.showError('signupErr', res.error || 'Could not create account.');
    return;
  }
  enterMentee(res);
}

async function handleMenteeMagicLink({ email }) {
  const res = await api.requestLogin({ role: 'mentee', email });
  if (!res.ok) {
    auth.showError('loginErr', res.error || 'Could not send link.');
    return;
  }
  auth.showSuccess('loginErr', 'Check your email for a one-time login link (expires in 15 minutes).');
  toast.show(res.previewLink ? `Preview: ${res.previewLink}` : 'Login link sent');
}

async function handleMentorSignIn({ email, pin }) {
  const res = await api.loginWithPin({ role: 'mentor', email, pin });
  if (!res.ok) {
    auth.showError('mentorErr', res.error || 'Could not sign in.');
    return;
  }
  enterMentor(res);
}

async function handleMentorMagicLink({ email }) {
  const res = await api.requestLogin({ role: 'mentor', email });
  if (!res.ok) {
    auth.showError('mentorLinkErr', res.error || 'Could not send link.');
    return;
  }
  auth.showSuccess('mentorLinkErr', 'Check your email for a one-time login link (expires in 15 minutes).');
  toast.show(res.previewLink ? `Preview: ${res.previewLink}` : 'Login link sent');
}

// Mentee session
function enterMentee(res) {
  session.token = res.token;
  session.role = 'mentee';
  session.firstName = res.firstName || '';
  session.email = res.email || '';
  persistSession();

  showView('mentee');
  topbar.setUser(session.email);
  hero.setGreeting(session.firstName);
  initMentee();
}

async function initMentee() {
  try {
    const [progressRes, posts] = await Promise.all([api.getProgress(), api.getBlackPage()]);
    if (!progressRes.ok) {
      if (/session/i.test(progressRes.error || '')) { clearSession(); showView('auth'); return; }
      toast.show(progressRes.error || 'Could not load progress');
      loadDay(1);
      return;
    }

    mstate.completed = progressRes.completed || {};
    mstate.currentDay = progressRes.currentDay || 1;
    mstate.posts = posts || [];
    if (progressRes.firstName) session.firstName = progressRes.firstName;
    hero.setGreeting(session.firstName);
    blackPage.setPosts(mstate.posts);

    if (progressRes.streakBroken && !mstate.restarted) {
      const when = progressRes.lastSubmitDate || 'your last visit';
      modal.show(
        'Your streak was broken',
        `Your last reflection was on ${when}. You missed a day, so your ${progressRes.calendarStreak || 0}-day streak was reset. Restart your journey, then complete today's reflection to begin a new streak.`,
        [{ text: 'Restart journey', variant: 'primary', onClick: handleRestartJourney }]
      );
    }

    loadDay(progressRes.currentDay || 1);
  } catch (e) {
    console.error('Init mentee error:', e);
    loadDay(1);
  }
}

async function loadDay(day) {
  mstate.day = Math.max(1, Math.min(TOTAL_DAYS, day));
  dayNav.setCurrentDay(mstate.day);
  reflectionForm.setDay(mstate.day);

  try {
    const res = await api.getDay(mstate.day);
    if (!res.ok) { toast.show(res.error || 'Could not load day'); return; }
    const data = res.response ? Object.assign({ comments: res.comments }, res.response) : { comments: res.comments };
    reflectionForm.fill(data);
  } catch (e) {
    console.error('Load day error:', e);
  }
}

async function handleSaveReflection(data) {
  reflectionForm.setLoading(true);
  try {
    const res = await api.saveDay({ ...data, day: mstate.day });
    if (!res.ok) { toast.show(res.error || 'Could not save'); return; }
    mstate.completed[data.day] = true;
    mstate.lastSaved = res.updatedAt || new Date().toISOString();
    dayNav.setCompleted(mstate.completed);
    reflectionForm.setLastSaved(mstate.lastSaved);
    toast.show(`Day ${data.day} saved`);
  } catch (e) {
    toast.show('Could not save. Please try again.');
  } finally {
    reflectionForm.setLoading(false);
  }
}

async function handleShareToBlackPage(text) {
  if (!text.trim()) { reflectionForm.container.querySelector('#stepTomorrow').focus(); return; }
  const shareBtn = reflectionForm.container.querySelector('#shareBtn');
  shareBtn.disabled = true;
  try {
    const res = await api.share({ day: mstate.day, thirdQuestion: text });
    if (!res.ok) { toast.show(res.error || 'Could not share'); return; }
    toast.show('Shared to the Black Page');
    const posts = await api.getBlackPage();
    mstate.posts = posts || [];
    blackPage.setPosts(mstate.posts);
  } catch (e) {
    toast.show('Could not share. Please try again.');
  } finally {
    shareBtn.disabled = false;
  }
}

async function handleRestartJourney() {
  try {
    const res = await api.restartJourney();
    if (!res.ok) { toast.show(res.error || 'Could not restart'); return; }
    mstate.restarted = true;
    modal.hide();
    toast.show('Journey restarted  –  complete today to start a new streak');
    loadDay(mstate.currentDay || 1);
  } catch (e) {
    toast.show('Could not restart. Please try again.');
  }
}

// Mentor session
function enterMentor(res) {
  session.token = res.token;
  session.role = 'mentor';
  session.email = (res.email || '').toLowerCase();
  persistSession();

  showView('mentor');
  loadMenteeList();
}

async function loadMenteeList() {
  try {
    const res = await api.listMentees();
    if (!res.ok) {
      if (/session/i.test(res.error || '')) { clearSession(); showView('auth'); return; }
      toast.show(res.error || 'Could not load mentees');
      return;
    }
    mentorDashboard.setMentees(res.mentees || []);
    mentorDashboard.showList();
  } catch (e) {
    console.error('Load mentee list error:', e);
  }
}

async function handleInviteMentee({ firstName, email }) {
  const res = await api.createInvite({ firstName, email });
  if (!res.ok) {
    mentorDashboard.container.querySelector('#inviteErr').textContent = res.error || 'Could not send invite.';
    return;
  }
  mentorDashboard.container.querySelector('#inviteForm').hidden = true;
  mentorDashboard.container.querySelector('#invName').value = '';
  mentorDashboard.container.querySelector('#invEmail').value = '';
  toast.show(res.previewLink ? `Invite created: ${res.previewLink}` : `Invite sent to ${res.email}`);
}

async function handleReassignMentee({ menteeId, mentorEmail }) {
  const res = await api.reassignMentee({ menteeId, mentorEmail });
  if (!res.ok) { toast.show(res.error || 'Could not reassign'); return; }
  toast.show(`Assigned to ${res.mentorEmail}`);
  loadMenteeList();
}

async function handleAddMentorComment({ menteeId, day, comment }) {
  const res = await api.addComment({ menteeId, day, comment });
  if (!res.ok) { toast.show(res.error || 'Could not add comment'); return; }
  toast.show('Comment added');
  mentorDashboard.openDetail(menteeId); // Refresh detail
}

// Session management
function handleSignOut() {
  clearSession();
  api.signOut().then(() => {
    session.token = null; session.role = null; session.firstName = ''; session.email = '';
    showView('auth');
    auth.resetForms();
  });
}

async function handleUrlTokens() {
  const params = new URLSearchParams(location.search);
  const loginToken = params.get('login');
  const inviteToken = params.get('invite');

  if (inviteToken) {
    try { history.replaceState(null, '', location.pathname); } catch {}
    const res = await api.claimInvite(inviteToken);
    if (!res || !res.ok) { toast.show((res && res.error) || 'Invite link invalid or expired'); showView('auth'); auth.switchTab('mentee'); auth.setMenteeMode('signup'); return; }
    auth.switchTab('mentee');
    auth.setMenteeMode('signup');
    document.getElementById('suName').value = res.firstName || '';
    document.getElementById('suEmail').value = res.email || '';
    document.getElementById('suEmail').readOnly = true;
    document.getElementById('suPin').focus();
    toast.show('You\'ve been invited  –  set your PIN to begin');
  } else if (loginToken) {
    try { history.replaceState(null, '', location.pathname); } catch {}
    const res = await api.claimLogin(loginToken);
    if (!res || !res.ok) { toast.show((res && res.error) || 'Login link invalid or expired'); showView('auth'); return; }
    if (res.role === 'mentor') enterMentor(res); else enterMentee(res);
  }
}

function tryResumeSession() {
  const raw = readHashSession();
  if (!raw) {
    try { const stored = JSON.parse(localStorage.getItem('pdp.auth') || 'null'); if (stored) Object.assign(raw = {}, stored); } catch {}
  }
  if (!raw || !raw.token) { showView('auth'); return; }

  session.token = raw.token;
  session.role = raw.role;
  session.email = raw.email || '';
  session.firstName = raw.firstName || '';

  if (raw.role === 'mentor') {
    showView('mentor');
    loadMenteeList();
  } else {
    showView('mentee');
    initMentee();
  }
}

// Build info
api.buildInfo().then(info => {
  if (info?.version) {
    const tag = document.getElementById('buildTag');
    if (tag) tag.textContent = `build ${info.version}${info.mentorCount != null ? ` · mentors ${info.mentorCount}` : ''}`;
  }
}).catch(() => {});

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', initApp);
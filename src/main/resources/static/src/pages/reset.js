// reset.js — 90-Day Life Reset Tracker
// Editorial Aurora design + a personal plan builder.
//
// Philosophy (Atomic Habits): identity first, start embarrassingly small,
// stack habits onto anchors, raise difficulty only as layers become automatic
// (Foundation → Build → Compound), and never miss twice.
//
// The 3-step setup (who you are → what to rebuild → intensity) composes a
// 13-week plan from the habit library below. Everything stays editable per
// week, and all state syncs to MySQL via /api/reset.
// Route: #/reset

const api = (url, opts = {}) => {
  let token = localStorage.getItem('lifeos_token');
  if (token) {
    try { const p = JSON.parse(token); if (p.token) token = p.token; } catch {}
    token = token.replace(/^"|"$/g, '').replace(/^Bearer\s+/i, '');
  }
  return fetch(url, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers || {}),
    },
  });
};

// ─── Storage keys ──────────────────────────────────────────────────────────────

const RESET_KEY  = 'lifeos_reset_start';
const CHECKS_KEY = 'lifeos_reset_checks';
const SCORES_KEY = 'lifeos_reset_scores';
const HABITS_KEY = 'lifeos_reset_habits';   // per-week manual overrides
const PLAN_KEY   = 'lifeos_reset_plan';     // generated plan (persona/focuses/weeks/...)

// ─── Phases (structure is universal; contents are personal) ───────────────────

const PHASES = [
  { id: 0, label: 'Foundation', days: '1–30',  range: [1, 30],  color: 'var(--danger)',
    tag: 'Build the base',    focus: 'Install the anchors. Start smaller than feels useful.' },
  { id: 1, label: 'Build',     days: '31–60', range: [31, 60], color: 'var(--warning)',
    tag: 'Stack the layers',  focus: 'Anchors are automatic. Add intensity, one layer at a time.' },
  { id: 2, label: 'Compound',  days: '61–90', range: [61, 90], color: 'var(--success)',
    tag: 'Lock it in',        focus: 'This is who you are now. The system runs itself.' },
];

const PILLARS = [
  { key: 'sleep',    label: 'Sleep',    icon: '🌙' },
  { key: 'body',     label: 'Body',     icon: '💪' },
  { key: 'focus',    label: 'Focus',    icon: '🧠' },
  { key: 'morning',  label: 'Morning',  icon: '☀️' },
  { key: 'emotions', label: 'Emotions', icon: '❤️' },
  { key: 'purpose',  label: 'Purpose',  icon: '🎯' },
];

// ─── Setup choices ─────────────────────────────────────────────────────────────

const PERSONAS = [
  { id: 'tech',     label: 'Tech professional',     sub: 'You build software or want to ship more of it' },
  { id: 'learner',  label: 'Student · Learner',     sub: 'Studying, upskilling, preparing for exams' },
  { id: 'jobseek',  label: 'Job seeker',            sub: 'Applications, interviews, landing the role' },
  { id: 'creative', label: 'Creative',              sub: 'Writing, art, music — making things' },
  { id: 'nontech',  label: 'Non-tech professional', sub: 'Career growth outside of code' },
  { id: 'basics',   label: 'Rebuilding basics',     sub: 'Sleep, energy, calm — first things first' },
];

const FOCUSES = [
  { id: 'body',    label: 'Body & energy',     icon: 'fitness_center' },
  { id: 'sleep',   label: 'Sleep',             icon: 'bedtime' },
  { id: 'focus',   label: 'Deep focus',        icon: 'psychology' },
  { id: 'career',  label: 'Career & skills',   icon: 'work' },
  { id: 'money',   label: 'Money discipline',  icon: 'savings' },
  { id: 'mind',    label: 'Journaling & mind', icon: 'self_improvement' },
  { id: 'reading', label: 'Reading',           icon: 'menu_book' },
  { id: 'create',  label: 'Creating',          icon: 'palette' },
  { id: 'detox',   label: 'Digital detox',     icon: 'phonelink_off' },
];

const INTENSITIES = [
  { id: 'gentle',   label: 'Gentle',   sub: '2–3 habits a week. Quietly consistent.', perWeek: 3 },
  { id: 'standard', label: 'Standard', sub: '3–4 habits a week. The classic ramp.',   perWeek: 4 },
  { id: 'intense',  label: 'Intense',  sub: '4–5 habits a week. You want pressure.',  perWeek: 5 },
];

// ─── Habit library ─────────────────────────────────────────────────────────────
// Each focus has habits per phase, ordered easiest-first. The generator picks
// by week so difficulty ramps inside each phase too. Phase 1 entries obey the
// two-minute rule; phase 3 entries assume the habit is near-automatic.

const ANCHORS = {
  p1: ['Wake at the same time daily — no snooze', 'No phone for the first 30 min', 'Water before anything else'],
  p2: ['Same wake time, 7 days a week', 'Morning sunlight within 30 min', 'No phone for the first 45 min'],
  p3: ['Full morning anchor on autopilot', 'Protect your wake time like a meeting'],
};

const LIBRARY = {
  body: {
    p1: ['Walk 10 minutes after one meal', 'Move 15 min, 3x this week', 'Stretch 5 min before bed'],
    p2: ['Train 3x this week — gym, run, or yoga', 'Hit 8k steps daily', 'Loose protein target at each meal'],
    p3: ['Train 4x this week', 'Progress photo + measurements', 'One longer session on the weekend'],
  },
  sleep: {
    p1: ['Lights down 30 min before bed', 'Phone charges outside the bedroom', 'In bed by a fixed time, 5 nights'],
    p2: ['Screens off 30 min before sleep', 'Fixed bedtime 6 nights this week', 'No caffeine after 2 PM'],
    p3: ['7+ hours nightly, all week', 'Same sleep window, weekends included'],
  },
  focus: {
    p1: ['One 25-min deep block daily — phone away', 'Write tomorrow\'s #1 priority each night', 'Single-tab work for one task a day'],
    p2: ['90-min deep block before noon', 'No social media before 6 PM', 'Plan the week every Sunday (30 min)'],
    p3: ['Two deep blocks daily', 'Deep work before any input — no news, no feeds'],
  },
  money: {
    p1: ['Log every expense — takes 10 seconds', 'Check your wallet page once daily', 'One no-spend day this week'],
    p2: ['Weekly money review (15 min, Sunday)', 'Set this month\'s budget and watch it', 'Two no-spend days this week'],
    p3: ['Automate a saving on payday', 'Month review: spend vs plan, adjust once'],
  },
  mind: {
    p1: ['One line in the journal before bed', 'Name today\'s mood — one tap', '3 slow breaths before opening any app'],
    p2: ['10-min journal at night', '10-min morning breathwork', 'Weekly reflection — what worked, what didn\'t'],
    p3: ['Journal daily — it\'s who you are now', 'Monthly letter to your future self'],
  },
  reading: {
    p1: ['Read 2 pages — after brushing teeth', 'Book on the pillow, phone across the room', 'Read 10 min, 4 days this week'],
    p2: ['Read 20 min daily', 'Replace one scroll session with the book', 'Finish one book this month'],
    p3: ['30 min daily reading', 'Note one idea per book in the journal'],
  },
  create: {
    p1: ['Create for 10 min — bad is allowed', 'Carry an idea note — capture one a day', 'Finish one tiny piece this week'],
    p2: ['45-min creating block, 4x this week', 'Share one piece — anywhere', 'Study one creator you admire (30 min)'],
    p3: ['Daily creating block', 'Publish weekly — done over perfect'],
  },
  detox: {
    p1: ['No phone at meals', 'Delete one app you doom-scroll', 'Grayscale screen after 9 PM'],
    p2: ['No social media before 6 PM', 'Phone-free first and last hour of the day', 'One screen-free evening this week'],
    p3: ['Screen time half of day-1 level', 'One full screen-free day this month'],
  },
};

// Career & skills — generated per persona.
const CAREER = {
  tech: {
    p1: ['30 min on your craft daily — one problem or one commit', 'Pick the one project that matters', 'Read code for 15 min'],
    p2: ['1 hour build/practice daily', 'Ship one visible feature a week', 'One mock interview or code review weekly'],
    p3: ['Project demo-ready — show a real user', 'Update resume/portfolio with what you built'],
  },
  learner: {
    p1: ['25-min study block daily — books open is the win', 'Plan the week\'s topics on Sunday', 'Review yesterday\'s notes (10 min)'],
    p2: ['Two study blocks daily', 'Practice test or recall session weekly', 'Teach one concept to someone (or paper)'],
    p3: ['Full mock test weekly', 'Close the syllabus gaps — list and clear them'],
  },
  jobseek: {
    p1: ['Polish one resume section', 'Apply to 2 roles this week', 'List 10 target companies'],
    p2: ['Apply 3x per week + follow up', 'One mock interview weekly', 'Reach out to 5 people on LinkedIn'],
    p3: ['Apply daily, follow up all open threads', 'Negotiation prep — know your number'],
  },
  creative: {
    p1: ['30 min on your portfolio piece', 'Collect 5 references this week', 'One small finished piece weekly'],
    p2: ['Build the portfolio — one piece a week', 'Share work publicly weekly', 'Pitch or submit somewhere this week'],
    p3: ['Portfolio live and current', 'One collaboration or commission attempt'],
  },
  nontech: {
    p1: ['30 min on a skill your next role needs', 'Write down where you want to be in 2 years', 'One course lesson daily'],
    p2: ['Visible win at work weekly — note it', 'Coffee chat with someone a level up', 'Finish the course module'],
    p3: ['Ask for the bigger scope / raise / role', 'Update your story — resume and LinkedIn'],
  },
  basics: {
    p1: ['Tidy one surface daily — 5 min', 'Plan tomorrow in 3 lines', 'One small task you\'ve been avoiding'],
    p2: ['Weekly admin hour — papers, bills, errands', 'One bigger avoided task per week', 'Plan the week every Sunday'],
    p3: ['Life admin on autopilot', 'Start the next 90-day question: what now?'],
  },
};

// Milestone copy per focus (used at days 14 / 45 / 75).
const FOCUS_MILESTONES = {
  body:    ['Body is moving', 'Training is a given now', 'Visibly changing'],
  sleep:   ['Sleep is settling', 'A real sleep window exists', 'Rest is your default'],
  focus:   ['Focus blocks are holding', 'Deep work before noise', 'Distraction lost'],
  career:  ['Career is moving', 'Momentum is visible', 'Proof in hand'],
  money:   ['Every rupee seen', 'Spending has a shape', 'Saving is automatic'],
  mind:    ['The journal is alive', 'You can hear yourself think', 'Calm is the baseline'],
  reading: ['Pages are turning', 'The book beat the feed', 'A reader again'],
  create:  ['Making, not just consuming', 'Work is being shared', 'A body of work exists'],
  detox:   ['The phone lost round one', 'Evenings are yours', 'Attention reclaimed'],
};

// ─── Plan generation ───────────────────────────────────────────────────────────

function phaseOfWeek(w) { return w <= 4 ? 'p1' : w <= 9 ? 'p2' : 'p3'; }

function pick(arr, i) { return arr[i % arr.length]; }

function generatePlan({ persona, focuses, intensity }) {
  const per = (INTENSITIES.find(x => x.id === intensity) || INTENSITIES[1]).perWeek;
  const lib = (f) => f === 'career' ? (CAREER[persona] || CAREER.basics) : LIBRARY[f];

  const weeks = {};
  for (let w = 1; w <= 13; w++) {
    const ph = phaseOfWeek(w);
    const idx = ph === 'p1' ? w - 1 : ph === 'p2' ? w - 5 : w - 10;
    const list = [pick(ANCHORS[ph], idx)];

    // Gentle: rotate one focus out each week so no one drowns.
    let active = focuses;
    if (per <= 3 && focuses.length > 2) {
      active = focuses.filter((_, i) => i !== (w % focuses.length));
    }
    active.forEach(f => { if (lib(f)) list.push(pick(lib(f)[ph], idx)); });

    // Intense: a second habit from the primary focus.
    if (per >= 5 && focuses[0] && lib(focuses[0])) {
      const extra = pick(lib(focuses[0])[ph], idx + 1);
      if (!list.includes(extra)) list.push(extra);
    }

    // Checkpoint weeks get the review task.
    if (w === 4)  list.push('Day 30 check-in — rate your six pillars');
    if (w === 9)  list.push('Day 60 check-in — compare to Day 30');
    if (w === 13) list.push('Day 90 check-in — compare 1 → 30 → 60 → 90');

    weeks[w] = list.slice(0, Math.max(per, 3) + (w === 4 || w === 9 || w === 13 ? 1 : 0));
  }

  const fm = (slot) => {
    const f = focuses[slot];
    return f ? (FOCUS_MILESTONES[f] || FOCUS_MILESTONES.mind)[slot] : null;
  };
  const milestones = [
    { day: 7,  label: 'First anchor holds', desc: 'Seven straight days of your wake time. The base is real.' },
    { day: 14, label: fm(0) || 'Two weeks in', desc: 'The first layer stopped needing willpower.' },
    { day: 30, label: 'You look different to yourself', desc: 'Foundation done. Rate each pillar today.' },
    { day: 45, label: fm(1) || 'Halfway strong', desc: 'The second layer is stacking on the first.' },
    { day: 60, label: 'People notice', desc: 'Someone comments. Energy stable. Build phase complete.' },
    { day: 75, label: fm(2) || 'The system runs itself', desc: 'You stopped negotiating with yourself.' },
    { day: 90, label: 'Reset complete', desc: 'Compare Day 1 → 90 scores. Plan the next 90.' },
  ];

  // Ideal day — composed from the chosen focuses.
  const careerLabel = {
    tech: 'Build — your project / craft', learner: 'Study block — main subject',
    jobseek: 'Applications + interview prep', creative: 'Portfolio piece',
    nontech: 'Skill block — your next role', basics: 'The one avoided task',
  }[persona] || 'Deep work';
  const schedule = [
    { time: 'Wake',      items: ['Same time daily — no snooze', 'Water + sunlight', 'No phone yet'] },
    { time: '+15 min',   items: focuses.includes('mind') ? ['10 min breathwork or journal line', 'Set the #1 priority'] : ['Get ready, unhurried', 'Set the #1 priority'] },
    { time: 'Morning',   items: [focuses.includes('career') ? careerLabel : 'Deep block 1 — your most important thing', 'Phone in another room'] },
    { time: 'Midday',    items: ['Break — walk outside', 'Real lunch, no screens'] },
    { time: 'Afternoon', items: ['Deep block 2 — second priority', focuses.includes('money') ? 'Log today\'s spending' : 'Admin / errands'] },
    ...(focuses.includes('body') ? [{ time: 'Evening', items: ['Move — gym, run, or long walk', 'Water check'] }] : []),
    { time: 'Night',     items: [
        focuses.includes('reading') ? 'Read 20 min — book, not feed' : null,
        focuses.includes('create') ? 'Create 30 min — bad is allowed' : null,
        focuses.includes('mind') ? 'Journal 10 min' : 'Plan tomorrow in 3 lines',
      ].filter(Boolean) },
    { time: 'Wind-down', items: ['Screens off', 'Lights low', 'Sleep at your fixed time'] },
  ];

  return { persona, focuses, intensity, weeks, milestones, schedule, v: 2 };
}

// ─── State helpers ─────────────────────────────────────────────────────────────

function escapeHtml(s) {
  return String(s || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function getStartDate() { return localStorage.getItem(RESET_KEY); }
function setStartDate(d) { localStorage.setItem(RESET_KEY, d); pushStateToServer(); }

function getPlan() {
  try { const p = JSON.parse(localStorage.getItem(PLAN_KEY)); return p?.weeks ? p : null; } catch { return null; }
}
function savePlan(plan) { localStorage.setItem(PLAN_KEY, JSON.stringify(plan)); pushStateToServer(); }

function getCurrentDay() {
  const start = getStartDate();
  if (!start) return 0;
  return Math.min(Math.floor((Date.now() - new Date(start).getTime()) / 86400000) + 1, 90);
}
function getCurrentPhase(day) { return day <= 30 ? 0 : day <= 60 ? 1 : 2; }
function getCurrentWeek(day) { return Math.min(Math.ceil(day / 7), 13); }

function getChecks() {
  try { return JSON.parse(localStorage.getItem(CHECKS_KEY)) || {}; } catch { return {}; }
}
function saveChecks(c) { localStorage.setItem(CHECKS_KEY, JSON.stringify(c)); pushStateToServer(); }

function getScores() {
  try { return JSON.parse(localStorage.getItem(SCORES_KEY)) || {}; } catch { return {}; }
}
function saveScores(s) { localStorage.setItem(SCORES_KEY, JSON.stringify(s)); pushStateToServer(); }

function getCustomHabits() {
  try { return JSON.parse(localStorage.getItem(HABITS_KEY)) || {}; } catch { return {}; }
}
function saveCustomHabits(m) { localStorage.setItem(HABITS_KEY, JSON.stringify(m)); pushStateToServer(); }

// Week list priority: manual override → generated plan → starter fallback.
const FALLBACK_WEEK = ['Wake at the same time daily', 'No phone for the first 30 min', 'One small win — write it down'];
function getWeekHabits(week) {
  const custom = getCustomHabits()[String(week)];
  if (Array.isArray(custom) && custom.length) return custom;
  const plan = getPlan();
  if (plan?.weeks?.[week]?.length) return plan.weeks[week];
  return FALLBACK_WEEK;
}

function getTodayKey() { return new Date().toISOString().slice(0, 10); }

// ─── Server sync ──────────────────────────────────────────────────────────────

let _syncTimer = null;
let _dirty = false; // local writes pending upload — hydration must not clobber them

function buildSyncPayload() {
  return JSON.stringify({
    startDate: localStorage.getItem(RESET_KEY),
    checks:    localStorage.getItem(CHECKS_KEY) || '{}',
    scores:    localStorage.getItem(SCORES_KEY) || '{}',
    habits:    localStorage.getItem(HABITS_KEY) || '{}',
    plan:      localStorage.getItem(PLAN_KEY)   || '',
  });
}

async function doPush() {
  clearTimeout(_syncTimer);
  const payload = buildSyncPayload();
  try {
    await api('/api/reset', { method: 'PUT', body: payload });
    // Only clean if nothing changed while the request was in flight.
    if (payload === buildSyncPayload()) _dirty = false;
  } catch {}
}

function pushStateToServer() {
  _dirty = true;
  clearTimeout(_syncTimer);
  _syncTimer = setTimeout(doPush, 600);
}

async function hydrateFromServer() {
  // A re-render runs this immediately after every action; if a local write
  // hasn't reached the server yet, the stale server copy must NOT win
  // (it was resurrecting cleared resets and undoing toggles).
  if (_dirty) return false;
  try {
    const res = await api('/api/reset');
    if (!res.ok) return false;
    const s = await res.json();
    if (s.startDate) {
      const changed =
        localStorage.getItem(RESET_KEY)  !== s.startDate ||
        (s.checks && localStorage.getItem(CHECKS_KEY) !== s.checks) ||
        (s.scores && localStorage.getItem(SCORES_KEY) !== s.scores) ||
        (s.habits && localStorage.getItem(HABITS_KEY) !== s.habits) ||
        (s.plan   && localStorage.getItem(PLAN_KEY)   !== s.plan);
      localStorage.setItem(RESET_KEY, s.startDate);
      if (s.checks) localStorage.setItem(CHECKS_KEY, s.checks);
      if (s.scores) localStorage.setItem(SCORES_KEY, s.scores);
      if (s.habits) localStorage.setItem(HABITS_KEY, s.habits);
      if (s.plan)   localStorage.setItem(PLAN_KEY,   s.plan);
      return changed;
    }
    if (localStorage.getItem(RESET_KEY)) pushStateToServer();
    return false;
  } catch { return false; }
}

// ─── Small pieces ──────────────────────────────────────────────────────────────

function ringSVG(pct, color, size = 116, stroke = 9) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (Math.min(100, pct) / 100) * circ;
  const cx = size / 2;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg);">
    <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="var(--fill-08)" stroke-width="${stroke}"/>
    <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
      stroke-dasharray="${dash} ${circ}" stroke-linecap="round"
      style="transition:stroke-dasharray .8s var(--ease-out);"/>
  </svg>`;
}

function showToast(msg) {
  document.querySelector('.reset-toast')?.remove();
  const t = document.createElement('div');
  t.className = 'reset-toast';
  t.textContent = msg;
  t.style.cssText = `position:fixed;bottom:90px;left:50%;transform:translateX(-50%);
    background:var(--bg-glass-strong);color:var(--text-primary);
    border:1px solid var(--line-soft);backdrop-filter:blur(24px);
    padding:9px 18px;border-radius:999px;font-size:13px;z-index:99999;white-space:nowrap;`;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2000);
}

// UI state
let _scoreTag = null;
let _editingHabits = false;
let _setupOpen = false;       // wizard visible?
let _setupStep = 0;           // 0 persona · 1 focuses · 2 intensity
let _setupSel = { persona: null, focuses: [], intensity: 'standard' };
let _rebuildMode = false;     // wizard opened from an already-started reset

// ─── Setup wizard ──────────────────────────────────────────────────────────────

function optionCard(action, id, label, sub, selected, icon) {
  return `
    <button data-raction="${action}" data-rid="${id}"
      style="text-align:left;padding:16px 18px;border-radius:14px;font-family:inherit;cursor:pointer;
             border:1px solid ${selected ? 'var(--aurora-2)' : 'var(--line-hairline)'};
             background:${selected ? 'var(--fill-06)' : 'var(--bg-elev-1)'};
             transition:all 0.18s var(--ease-out);display:flex;gap:14px;align-items:flex-start;">
      ${icon ? `<span class="material-symbols-outlined" style="font-size:20px;color:${selected ? 'var(--aurora-1)' : 'var(--text-tertiary)'};margin-top:1px;">${icon}</span>` : ''}
      <span>
        <span style="display:block;font-size:14px;font-weight:600;color:var(--text-primary);">${label}</span>
        ${sub ? `<span style="display:block;font-size:12px;color:var(--text-tertiary);margin-top:3px;line-height:1.45;">${sub}</span>` : ''}
      </span>
    </button>`;
}

function renderSetup() {
  const steps = ['Who you are', 'What to rebuild', 'How hard'];
  const dots = steps.map((s, i) => `
    <span style="display:inline-flex;align-items:center;gap:7px;">
      <span style="width:7px;height:7px;border-radius:50%;background:${i <= _setupStep ? 'var(--aurora-2)' : 'var(--fill-12)'};"></span>
      <span class="t-meta" style="font-size:11px;color:${i === _setupStep ? 'var(--text-secondary)' : 'var(--text-quaternary)'};">${s}</span>
    </span>`).join('<span style="width:18px;"></span>');

  let body = '';
  if (_setupStep === 0) {
    body = `
      <h3 class="t-h2" style="margin-bottom:6px;">Who are you right now?</h3>
      <p class="t-meta" style="margin-bottom:20px;">This shapes your career & skills habits and your ideal day. No wrong answer.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;">
        ${PERSONAS.map(p => optionCard('setup-persona', p.id, p.label, p.sub, _setupSel.persona === p.id)).join('')}
      </div>`;
  } else if (_setupStep === 1) {
    body = `
      <h3 class="t-h2" style="margin-bottom:6px;">What do you want to rebuild?</h3>
      <p class="t-meta" style="margin-bottom:20px;">Pick up to <b>3</b>. Fewer is stronger — every habit is a vote for who you're becoming.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;">
        ${FOCUSES.map(f => optionCard('setup-focus', f.id, f.label, null, _setupSel.focuses.includes(f.id), f.icon)).join('')}
      </div>`;
  } else {
    body = `
      <h3 class="t-h2" style="margin-bottom:6px;">How hard do you want to go?</h3>
      <p class="t-meta" style="margin-bottom:20px;">Start one level below your ego. You can edit any week later.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;">
        ${INTENSITIES.map(x => optionCard('setup-intensity', x.id, x.label, x.sub, _setupSel.intensity === x.id)).join('')}
      </div>`;
  }

  const canNext =
    (_setupStep === 0 && _setupSel.persona) ||
    (_setupStep === 1 && _setupSel.focuses.length >= 1) ||
    _setupStep === 2;

  return `
    <section class="fade-in-up" style="margin-bottom:80px;">
      <div class="eyebrow" style="margin-bottom:14px;">Reset · ${_rebuildMode ? 'Rebuild your plan' : 'Setup'}</div>
      <div style="display:flex;align-items:center;margin-bottom:32px;">${dots}</div>
      ${body}
      <div style="display:flex;gap:12px;margin-top:28px;align-items:center;">
        ${_setupStep > 0
          ? `<button class="btn-ghost" data-raction="setup-back" style="padding:11px 22px;">Back</button>`
          : `<button class="btn-ghost" data-raction="setup-cancel" style="padding:11px 22px;">Cancel</button>`}
        <button class="btn-primary" data-raction="${_setupStep === 2 ? 'setup-finish' : 'setup-next'}"
          style="padding:11px 28px;${canNext ? '' : 'opacity:0.4;pointer-events:none;'}">
          ${_setupStep === 2 ? (_rebuildMode ? 'Rebuild my plan' : 'Generate my 90 days') : 'Continue'}
        </button>
      </div>
    </section>`;
}

// ─── Render ────────────────────────────────────────────────────────────────────

export function render() {
  if (_setupOpen) return renderSetup();

  const started  = !!getStartDate();
  const day      = getCurrentDay();
  const phaseIdx = getCurrentPhase(day);
  const phase    = PHASES[phaseIdx];
  const week     = getCurrentWeek(day);
  const plan     = getPlan();
  const weekHabits = getWeekHabits(week);
  const checks   = getChecks();
  const todayKey = getTodayKey();
  const scores   = getScores();

  const milestones = plan?.milestones?.length ? plan.milestones : generatePlan({ persona: 'basics', focuses: ['sleep'], intensity: 'standard' }).milestones;
  const schedule   = plan?.schedule?.length ? plan.schedule : null;

  const milestonesPassed = milestones.filter(m => day >= m.day).length;
  const nextMilestone = milestones.find(m => day < m.day);
  const phasePct = !started ? 0 : Math.round(((day - phase.range[0] + 1) / 30) * 100);
  const totalPct = Math.round((day / 90) * 100);

  const checksDoneToday = weekHabits.filter((_, i) => checks[`${todayKey}_${i}`]).length;
  const todayPct = weekHabits.length ? Math.round((checksDoneToday / weekHabits.length) * 100) : 0;

  const unlockDay = { day1: 0, day30: 30, day60: 60, day90: 90 };
  if (!_scoreTag || day < unlockDay[_scoreTag]) {
    _scoreTag = ['day90', 'day60', 'day30', 'day1'].find(t => day >= unlockDay[t]) || 'day1';
  }
  const checkinDay = [1, 30, 60, 90].includes(day) ? day : null;
  const checkinTag = checkinDay ? { 1: 'day1', 30: 'day30', 60: 'day60', 90: 'day90' }[checkinDay] : null;

  // ── Not started: invitation + what-happens ──
  if (!started) {
    return `
      <section class="fade-in-up" style="margin-bottom:56px;">
        <div class="eyebrow" style="margin-bottom:14px;">Reset</div>
        <h1 class="t-display">90 days.<br><span style="color:var(--text-tertiary);font-weight:500;">One rebuild.</span></h1>
        <p class="t-body" style="margin-top:18px;max-width:520px;">
          A structured rebuild of the life you actually want — built around <i>your</i> background
          and what <i>you</i> want to change. Small habits first; they compound.
        </p>
        <button class="btn-primary" data-raction="setup-open" style="margin-top:28px;padding:14px 32px;">Begin — 30-second setup</button>
      </section>

      <section class="fade-in-up delay-1" style="border-top:1px solid var(--line-hairline);padding-top:36px;margin-bottom:48px;">
        <div class="eyebrow" style="margin-bottom:20px;">How it works</div>
        ${[
          ['tune',            '1 · Answer 3 quick questions', 'Who you are, what to rebuild (pick up to 3), and how hard to go. Your 13-week plan is generated from that — no one else\'s habits.'],
          ['checklist',       '2 · Check off a small weekly list, daily', 'Week 1 is almost insultingly easy on purpose — habits that survive are habits that started small. Missed a day? Fine. Never miss twice.'],
          ['flag',            '3 · Milestones land on days 7, 14, 30, 45, 60, 75, 90', 'Markers of real, visible change — not just streaks.'],
          ['monitoring',      '4 · Rate yourself at Day 1, 30, 60, 90', 'Six life pillars, 0–10. Day 1 is your baseline; the gap by Day 90 is your proof of change.'],
          ['edit',            'Everything stays editable', 'Any week\'s habits can be rewritten, and the whole plan can be rebuilt from the 3 questions at any time.'],
          ['logout',          'Not for you? That\'s fine', 'You can restart from Day 1 or close the reset entirely from the bottom of the tracker — nothing else in the app is touched. This tab just waits quietly.'],
        ].map(([icon, t, s]) => `
          <div style="display:flex;gap:18px;align-items:flex-start;padding:16px 0;border-bottom:1px solid var(--line-hairline);">
            <span class="material-symbols-outlined" style="font-size:20px;color:var(--aurora-1);flex-shrink:0;margin-top:2px;">${icon}</span>
            <div>
              <div style="font-size:15px;font-weight:600;color:var(--text-primary);">${t}</div>
              <p class="t-meta" style="margin-top:3px;max-width:560px;">${s}</p>
            </div>
          </div>`).join('')}
      </section>

      <section class="fade-in-up delay-2" style="border-top:1px solid var(--line-hairline);padding-top:36px;">
        <div class="eyebrow" style="margin-bottom:20px;">The three phases</div>
        ${PHASES.map((p, i) => `
          <div style="display:flex;gap:18px;align-items:flex-start;padding:18px 0;border-bottom:1px solid var(--line-hairline);">
            <span style="width:10px;height:10px;border-radius:50%;background:${p.color};flex-shrink:0;margin-top:6px;"></span>
            <div style="flex:1;">
              <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;">
                <span style="font-size:16px;font-weight:600;color:var(--text-primary);">${p.label}</span>
                <span class="t-meta">Days ${p.days} · ${p.tag}</span>
              </div>
              <p class="t-meta" style="margin-top:4px;">${p.focus}</p>
            </div>
          </div>
        `).join('')}
      </section>
    `;
  }

  // ── Started ──
  return `
    ${checkinTag ? `
    <section class="fade-in-up" style="margin-bottom:28px;">
      <div style="display:flex;align-items:center;gap:16px;padding:16px 20px;border-radius:var(--r-lg);
                  background:var(--fill-04);border:1px solid var(--aurora-glow-soft);">
        <span class="material-symbols-outlined" style="color:var(--aurora-1);font-size:22px;">monitoring</span>
        <div style="flex:1;">
          <div style="font-size:14px;font-weight:600;color:var(--text-primary);">Check-in day — Day ${day}</div>
          <p class="t-meta" style="margin-top:2px;">Rate your six pillars below. ${checkinDay === 1 ? 'This is your baseline.' : 'Compare with where you started.'}</p>
        </div>
        <button class="btn-primary" data-raction="goto-checkin" data-rid="${checkinTag}" style="padding:9px 18px;font-size:13px;flex-shrink:0;">Rate now</button>
      </div>
    </section>` : ''}

    ${started && !plan ? `
    <section class="fade-in-up" style="margin-bottom:28px;">
      <div style="display:flex;align-items:center;gap:16px;padding:16px 20px;border-radius:var(--r-lg);
                  background:var(--fill-04);border:1px solid var(--line-soft);">
        <span class="material-symbols-outlined" style="color:var(--aurora-1);font-size:22px;">tune</span>
        <div style="flex:1;">
          <div style="font-size:14px;font-weight:600;color:var(--text-primary);">Your plan predates the new builder</div>
          <p class="t-meta" style="margin-top:2px;">Answer 3 questions and get a plan built for you. Your day count, checks, and scores stay.</p>
        </div>
        <button class="btn-primary" data-raction="setup-rebuild" style="padding:9px 18px;font-size:13px;flex-shrink:0;">Rebuild plan</button>
      </div>
    </section>` : ''}

    <!-- Hero -->
    <section class="fade-in-up" style="margin-bottom:0;">
      <div class="eyebrow" style="margin-bottom:14px;">Reset · <span style="color:${phase.color};">${phase.label}</span></div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:40px;flex-wrap:wrap;">
        <div>
          <h1 class="t-display">Day ${day} <span style="color:var(--text-tertiary);font-weight:500;">of 90.</span></h1>
          <p class="t-body" style="margin-top:14px;max-width:480px;">${phase.focus}</p>
          ${nextMilestone
            ? `<p class="t-meta" style="margin-top:10px;">Next milestone · <b style="color:var(--text-secondary);">${escapeHtml(nextMilestone.label)}</b> on day ${nextMilestone.day}</p>`
            : `<p class="t-meta" style="margin-top:10px;color:var(--success);">All milestones cleared.</p>`}
        </div>
        <div style="display:flex;gap:24px;align-items:center;">
          <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
            <div style="position:relative;">
              ${ringSVG(todayPct, 'var(--aurora-2)')}
              <div style="position:absolute;inset:0;display:grid;place-items:center;">
                <span class="t-num" style="font-size:22px;">${checksDoneToday}/${weekHabits.length}</span>
              </div>
            </div>
            <span class="eyebrow" style="font-size:10px;">Today</span>
          </div>
          <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
            <div style="position:relative;">
              ${ringSVG(totalPct, phase.color)}
              <div style="position:absolute;inset:0;display:grid;place-items:center;">
                <span class="t-num" style="font-size:22px;">${totalPct}%</span>
              </div>
            </div>
            <span class="eyebrow" style="font-size:10px;">90-day</span>
          </div>
        </div>
      </div>

      <div style="margin-top:32px;padding:24px 0;border-top:1px solid var(--line-hairline);border-bottom:1px solid var(--line-hairline);">
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px;">
          <span class="t-meta">${phase.label} — days ${phase.days}</span>
          <span class="t-meta" style="font-variant-numeric:tabular-nums;">${Math.min(100, phasePct)}%</span>
        </div>
        <div class="bar-track bar-track-lg"><span class="bar-fill" style="width:${Math.min(100, phasePct)}%;background:${phase.color};"></span></div>
        <div style="display:flex;gap:6px;margin-top:14px;">
          ${PHASES.map(p => {
            const active = p.id === phaseIdx;
            const done = day > p.range[1];
            return `<span class="t-meta" style="flex:1;text-align:center;font-size:11px;letter-spacing:0.06em;text-transform:uppercase;
              color:${active ? p.color : done ? 'var(--text-secondary)' : 'var(--text-quaternary)'};">${done ? '✓ ' : ''}${p.label}</span>`;
          }).join('')}
        </div>
      </div>
    </section>

    <!-- Today's checklist -->
    <section class="reveal" style="padding:40px 0 8px;">
      <div style="display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin-bottom:6px;">
        <h3 class="t-h3">Today</h3>
        <div style="display:flex;align-items:center;gap:16px;">
          <span class="t-meta">Week ${week} · ${weekHabits.length - checksDoneToday} left</span>
          <button class="btn-link" data-raction="edit-habits" style="font-size:12px;color:var(--aurora-1);">${_editingHabits ? 'Cancel' : 'Edit'}</button>
        </div>
      </div>
      <p class="t-meta" style="margin-bottom:14px;">Your non-negotiables this week. Missed one yesterday? Fine — never miss twice.</p>

      ${_editingHabits ? `
        <div style="padding:4px 0 20px;">
          <textarea id="resetHabitEditor" rows="${Math.max(4, weekHabits.length + 1)}"
            style="width:100%;background:var(--fill-04);border:1px solid var(--line-soft);border-radius:14px;
                   padding:14px 16px;color:var(--text-primary);font-size:14px;font-family:inherit;line-height:1.8;
                   outline:none;resize:vertical;box-sizing:border-box;"
            placeholder="One habit per line">${weekHabits.map(escapeHtml).join('\n')}</textarea>
          <div style="display:flex;gap:10px;margin-top:12px;align-items:center;flex-wrap:wrap;">
            <button class="btn-primary" data-raction="save-habits" style="padding:9px 22px;font-size:13px;">Save week ${week}</button>
            <button class="btn-ghost" data-raction="default-habits" style="padding:9px 16px;font-size:12px;">Restore plan</button>
            <span class="t-meta" style="font-size:11px;">One habit per line · applies to week ${week} only</span>
          </div>
        </div>
      ` : `
        ${weekHabits.map((h, i) => {
          const key = `${todayKey}_${i}`;
          const done = !!checks[key];
          return `
          <div data-rcheck="${key}" style="display:flex;align-items:center;gap:16px;padding:15px 0;border-bottom:1px solid var(--line-hairline);cursor:pointer;">
            <span style="width:24px;height:24px;border-radius:50%;border:1.5px solid ${done ? 'transparent' : 'var(--line-strong)'};
              background:${done ? 'var(--aurora-2)' : 'transparent'};display:flex;align-items:center;justify-content:center;
              flex-shrink:0;transition:all 0.2s var(--ease-out);">
              ${done ? `<svg width="12" height="12" viewBox="0 0 12 12"><path fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 6l3 3 5-6"/></svg>` : ''}
            </span>
            <span style="font-size:15px;font-weight:500;color:${done ? 'var(--text-tertiary)' : 'var(--text-primary)'};
              text-decoration:${done ? 'line-through' : 'none'};transition:color 0.2s;">${escapeHtml(h)}</span>
          </div>`;
        }).join('')}
      `}
    </section>

    <!-- Milestones -->
    <section class="reveal" style="padding:40px 0 8px;">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:20px;">
        <h3 class="t-h3">Milestones</h3>
        <span class="t-meta">${milestonesPassed} of ${milestones.length}</span>
      </div>
      ${milestones.map((m, i) => {
        const passed = day >= m.day;
        const isNext = !passed && (!milestones[i - 1] || day >= milestones[i - 1].day);
        const phColor = PHASES[getCurrentPhase(m.day)].color;
        return `
        <div style="display:flex;gap:18px;align-items:flex-start;padding:16px 0;border-bottom:1px solid var(--line-hairline);${!passed && !isNext ? 'opacity:0.45;' : ''}">
          <span style="width:30px;height:30px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;
            font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;
            ${passed
              ? 'background:var(--aurora-2);color:white;border:1.5px solid transparent;'
              : isNext
                ? `border:1.5px solid ${phColor};color:${phColor};`
                : 'border:1.5px solid var(--line-soft);color:var(--text-tertiary);'}">
            ${passed ? '✓' : m.day}
          </span>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;">
              <span style="font-size:15px;font-weight:600;color:var(--text-primary);">${escapeHtml(m.label)}</span>
              <span class="t-meta" style="font-size:11px;">Day ${m.day}</span>
            </div>
            <p class="t-meta" style="margin-top:3px;">${escapeHtml(m.desc)}</p>
          </div>
        </div>`;
      }).join('')}
    </section>

    <!-- Check-ins -->
    <section class="reveal" id="resetScores" style="padding:40px 0 8px;">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:6px;">
        <h3 class="t-h3">Check-ins</h3>
        <span class="t-meta">Day 1 is your baseline</span>
      </div>
      <p class="t-meta" style="margin-bottom:16px;max-width:560px;">
        Rate six life pillars from 0–10 at each checkpoint. The numbers aren't the point —
        the <b>gap between Day 1 and Day 90</b> is. That gap is your proof of change.
      </p>
      <div style="display:flex;gap:6px;margin:0 0 22px;flex-wrap:wrap;">
        ${['day1', 'day30', 'day60', 'day90'].map(tag => {
          const labelMap = { day1: 'Day 1', day30: 'Day 30', day60: 'Day 60', day90: 'Day 90' };
          const unlocked = day >= unlockDay[tag];
          const active = tag === _scoreTag;
          return `<button data-rscoretag="${tag}" ${unlocked ? '' : 'disabled'}
            style="padding:7px 16px;border-radius:999px;font-size:12px;font-weight:500;font-family:inherit;cursor:${unlocked ? 'pointer' : 'default'};
            border:1px solid ${active ? 'var(--aurora-2)' : 'var(--line-hairline)'};
            background:${active ? 'var(--fill-06)' : 'transparent'};
            color:${unlocked ? (active ? 'var(--text-primary)' : 'var(--text-secondary)') : 'var(--text-quaternary)'};">
            ${labelMap[tag]}${unlocked ? '' : ' 🔒'}
          </button>`;
        }).join('')}
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px 48px;max-width:760px;">
        ${PILLARS.map(p => {
          const val = scores[`${_scoreTag}_${p.key}`] || 0;
          const base = scores[`day1_${p.key}`] || 0;
          const col = val >= 7 ? 'var(--success)' : val >= 4 ? 'var(--warning)' : val > 0 ? 'var(--danger)' : 'var(--text-quaternary)';
          const delta = (_scoreTag !== 'day1' && base > 0 && val > 0) ? val - base : null;
          return `
          <div style="display:flex;align-items:center;gap:14px;padding:6px 0;">
            <span style="font-size:16px;flex-shrink:0;">${p.icon}</span>
            <span class="t-meta" style="width:76px;flex-shrink:0;color:var(--text-secondary);">${p.label}</span>
            <input type="range" min="0" max="10" step="1" value="${val}"
              data-rscore="${p.key}" data-rtag="${_scoreTag}"
              style="flex:1;min-width:80px;height:4px;accent-color:var(--aurora-2);cursor:pointer;">
            <span style="width:62px;text-align:right;flex-shrink:0;overflow:hidden;">
              <span class="t-num" data-rscorenum="${p.key}" style="font-size:17px;color:${col};">${val || '—'}</span>
              ${delta !== null ? `<span class="t-meta" data-rscoredelta="${p.key}" style="font-size:10px;display:block;color:${delta > 0 ? 'var(--success)' : delta < 0 ? 'var(--danger)' : 'var(--text-quaternary)'};">${delta > 0 ? '+' + delta : delta === 0 ? '±0' : delta} vs day 1</span>` : ''}
            </span>
          </div>`;
        }).join('')}
      </div>
    </section>

    <!-- The plan + ideal day -->
    <section class="reveal" style="padding:40px 0 80px;">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:20px;">
        <h3 class="t-h3">The plan</h3>
        ${plan ? `<button class="btn-link" data-raction="setup-rebuild" style="font-size:12px;color:var(--text-tertiary);">Rebuild</button>` : ''}
      </div>

      ${plan ? `
        <p class="t-meta" style="margin-bottom:18px;">
          Built for a <b style="color:var(--text-secondary);">${escapeHtml(PERSONAS.find(x => x.id === plan.persona)?.label || 'rebuilder')}</b>
          rebuilding <b style="color:var(--text-secondary);">${plan.focuses.map(f => FOCUSES.find(x => x.id === f)?.label || f).join(' · ')}</b>
          at <b style="color:var(--text-secondary);">${escapeHtml(plan.intensity)}</b> pace.
        </p>` : ''}

      ${PHASES.map(p => {
        const active = p.id === phaseIdx;
        return `
        <div style="display:flex;gap:18px;align-items:flex-start;padding:16px 0;border-bottom:1px solid var(--line-hairline);">
          <span style="width:10px;height:10px;border-radius:50%;background:${p.color};flex-shrink:0;margin-top:7px;${active ? `box-shadow:0 0 12px ${p.color};` : 'opacity:0.6;'}"></span>
          <div style="flex:1;">
            <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;">
              <span style="font-size:15px;font-weight:600;color:var(--text-primary);">${p.label}</span>
              <span class="t-meta">Days ${p.days} · ${p.tag}${active ? ' · now' : ''}</span>
            </div>
            <p class="t-meta" style="margin-top:3px;">${p.focus}</p>
          </div>
        </div>`;
      }).join('')}

      ${schedule ? `
      <details style="margin-top:28px;border-top:1px solid var(--line-hairline);">
        <summary style="padding:18px 0;cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:15px;font-weight:600;color:var(--text-primary);">Your ideal day — grow into it by day 60</span>
          <span class="material-symbols-outlined" style="color:var(--text-tertiary);font-size:20px;">expand_more</span>
        </summary>
        <div style="padding-bottom:10px;">
          ${schedule.map(row => `
            <div style="display:flex;gap:18px;padding:11px 0;border-bottom:1px solid var(--line-hairline);">
              <span class="t-meta" style="min-width:86px;font-variant-numeric:tabular-nums;color:var(--text-secondary);padding-top:1px;">${escapeHtml(row.time)}</span>
              <span style="font-size:13px;color:var(--text-primary);line-height:1.6;">${row.items.map(escapeHtml).join(' · ')}</span>
            </div>
          `).join('')}
        </div>
      </details>` : ''}

      <!-- Manage — restart fresh or leave entirely -->
      <div style="margin-top:40px;padding-top:24px;border-top:1px solid var(--line-hairline);">
        <div class="eyebrow" style="margin-bottom:16px;">Manage</div>
        <div style="display:flex;gap:18px;align-items:flex-start;padding:14px 0;border-bottom:1px solid var(--line-hairline);">
          <span class="material-symbols-outlined" style="font-size:20px;color:var(--text-tertiary);flex-shrink:0;margin-top:4px;">restart_alt</span>
          <div style="flex:1;min-width:0;">
            <div style="font-size:14px;font-weight:600;color:var(--text-primary);">Restart from Day 1</div>
            <p class="t-meta" style="margin-top:2px;">Today becomes Day 1 again. Your plan is kept; daily checks and check-ins start over.</p>
          </div>
          <button class="btn-ghost" data-raction="restart-fresh" style="padding:8px 16px;font-size:12px;flex-shrink:0;">Restart</button>
        </div>
        <div style="display:flex;gap:18px;align-items:flex-start;padding:14px 0;">
          <span class="material-symbols-outlined" style="font-size:20px;color:var(--danger);flex-shrink:0;margin-top:4px;">close</span>
          <div style="flex:1;min-width:0;">
            <div style="font-size:14px;font-weight:600;color:var(--text-primary);">Close the 90-day reset</div>
            <p class="t-meta" style="margin-top:2px;">Not for you right now — clears everything and returns to the start page. Nothing else in the app is affected.</p>
          </div>
          <button class="btn-ghost" data-raction="close-reset" style="padding:8px 16px;font-size:12px;flex-shrink:0;color:var(--danger);border-color:rgba(251,113,133,0.3);">Close</button>
        </div>
      </div>
    </section>
  `;
}

// ─── After render ──────────────────────────────────────────────────────────────

export function afterRender() {
  const rerender = () => window.dispatchEvent(new Event('lifeos:state'));

  hydrateFromServer().then(changed => { if (changed && !_setupOpen) rerender(); });

  // Day 90 — the rebuild is complete. Once.
  if (getStartDate() && getCurrentDay() >= 90) {
    import("../lib/celebrate.js").then(m => m.celebrateReset90());
  }

  const page = document.querySelector('.aurora-page');
  if (!page) return;

  page.addEventListener('click', (e) => {
    const action = e.target.closest('[data-raction]')?.dataset.raction;
    const rid = e.target.closest('[data-rid]')?.dataset.rid;

    // ── Setup wizard ──
    if (action === 'setup-open')    { _setupOpen = true; _rebuildMode = false; _setupStep = 0; _setupSel = { persona: null, focuses: [], intensity: 'standard' }; rerender(); return; }
    if (action === 'setup-rebuild') {
      const p = getPlan();
      _setupOpen = true; _rebuildMode = true; _setupStep = 0;
      _setupSel = p ? { persona: p.persona, focuses: [...p.focuses], intensity: p.intensity } : { persona: null, focuses: [], intensity: 'standard' };
      rerender(); return;
    }
    if (action === 'setup-cancel')  { _setupOpen = false; rerender(); return; }
    if (action === 'setup-back')    { _setupStep = Math.max(0, _setupStep - 1); rerender(); return; }
    if (action === 'setup-next')    { _setupStep = Math.min(2, _setupStep + 1); rerender(); return; }
    if (action === 'setup-persona') { _setupSel.persona = rid; _setupStep = 1; rerender(); return; }
    if (action === 'setup-focus')   {
      const i = _setupSel.focuses.indexOf(rid);
      if (i >= 0) _setupSel.focuses.splice(i, 1);
      else if (_setupSel.focuses.length < 3) _setupSel.focuses.push(rid);
      else showToast('Three is the limit — fewer is stronger');
      rerender(); return;
    }
    if (action === 'setup-intensity') { _setupSel.intensity = rid; rerender(); return; }
    if (action === 'setup-finish') {
      if (!_setupSel.persona || !_setupSel.focuses.length) { showToast('Pick who you are and at least one focus'); return; }
      const plan = generatePlan(_setupSel);
      savePlan(plan);
      saveCustomHabits({}); // a new plan supersedes old manual edits
      if (!_rebuildMode) setStartDate(new Date().toISOString().slice(0, 10));
      _setupOpen = false;
      showToast(_rebuildMode ? 'Plan rebuilt for you ✓' : "Day 1 starts today. Let's go.");
      setTimeout(rerender, 250);
      return;
    }

    // ── Restart from Day 1: keep the plan, wipe progress, today = Day 1 ──
    if (action === 'restart-fresh') {
      if (!confirm('Restart from Day 1?\n\nToday becomes Day 1 again. Your plan and week edits are kept; daily checks and pillar check-ins start over.')) return;
      localStorage.setItem(CHECKS_KEY, '{}');
      localStorage.setItem(SCORES_KEY, '{}');
      localStorage.setItem(RESET_KEY, new Date().toISOString().slice(0, 10));
      pushStateToServer(); doPush();
      _editingHabits = false; _scoreTag = null;
      showToast('Day 1 starts today. Clean slate.');
      setTimeout(() => { rerender(); window.scrollTo({ top: 0 }); }, 250);
      return;
    }

    // ── Close entirely: wipe all reset state, land on the start page ──
    if (action === 'close-reset') {
      if (!confirm('Close the 90-day reset?\n\nThis clears the start date, plan, checks, and check-ins. Nothing else in the app is affected. You can begin again anytime.')) return;
      localStorage.removeItem(RESET_KEY);
      localStorage.removeItem(PLAN_KEY);
      localStorage.removeItem(HABITS_KEY);
      localStorage.removeItem(CHECKS_KEY);
      localStorage.removeItem(SCORES_KEY);
      pushStateToServer(); doPush();
      _setupOpen = false; _editingHabits = false; _scoreTag = null;
      showToast('Closed. The start page is here if you ever want it.');
      setTimeout(() => { rerender(); window.scrollTo({ top: 0 }); }, 250);
      return;
    }

    // ── Check-in banner ──
    if (action === 'goto-checkin') {
      if (rid) _scoreTag = rid;
      rerender();
      setTimeout(() => document.getElementById('resetScores')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
      return;
    }

    // ── Habit check toggle ──
    const checkRow = e.target.closest('[data-rcheck]');
    if (checkRow) {
      const key = checkRow.dataset.rcheck;
      const checks = getChecks();
      checks[key] = !checks[key];
      saveChecks(checks);
      window.lifeosHaptic?.(checks[key] ? 'success' : 'light');
      rerender();
      return;
    }

    // ── Edit habits ──
    if (action === 'edit-habits') { _editingHabits = !_editingHabits; rerender(); return; }
    if (action === 'save-habits') {
      const lines = (document.getElementById('resetHabitEditor')?.value || '')
        .split('\n').map(l => l.trim()).filter(Boolean);
      if (!lines.length) { showToast('Add at least one habit'); return; }
      const week = getCurrentWeek(getCurrentDay());
      const map = getCustomHabits();
      map[String(week)] = lines;
      saveCustomHabits(map);
      _editingHabits = false;
      showToast(`Week ${week} updated ✓`);
      rerender(); return;
    }
    if (action === 'default-habits') {
      const week = getCurrentWeek(getCurrentDay());
      const map = getCustomHabits();
      delete map[String(week)];
      saveCustomHabits(map);
      _editingHabits = false;
      showToast('Back to your plan');
      rerender(); return;
    }

    // ── Scores checkpoint switch ──
    const tagBtn = e.target.closest('[data-rscoretag]');
    if (tagBtn && !tagBtn.disabled) { _scoreTag = tagBtn.dataset.rscoretag; rerender(); return; }
  });

  // Score sliders — live number update, debounced persist
  page.addEventListener('input', (e) => {
    const slider = e.target.closest('[data-rscore]');
    if (!slider) return;
    const key = slider.dataset.rscore;
    const tag = slider.dataset.rtag;
    const val = parseInt(slider.value, 10);
    const scores = getScores();
    scores[`${tag}_${key}`] = val;
    saveScores(scores);
    const num = page.querySelector(`[data-rscorenum="${key}"]`);
    if (num) {
      num.textContent = val || '—';
      num.style.color = val >= 7 ? 'var(--success)' : val >= 4 ? 'var(--warning)' : val > 0 ? 'var(--danger)' : 'var(--text-quaternary)';
    }
    const deltaEl = page.querySelector(`[data-rscoredelta="${key}"]`);
    if (deltaEl) {
      const base = scores[`day1_${key}`] || 0;
      if (tag !== 'day1' && base > 0 && val > 0) {
        const d = val - base;
        deltaEl.textContent = `${d > 0 ? '+' + d : d === 0 ? '±0' : d} vs day 1`;
        deltaEl.style.color = d > 0 ? 'var(--success)' : d < 0 ? 'var(--danger)' : 'var(--text-quaternary)';
      }
    }
  });

  // ⌘K intent (kept for compatibility)
  const intent = sessionStorage.getItem('reset_intent');
  if (intent) sessionStorage.removeItem('reset_intent');

  requestAnimationFrame(() => {
    document.querySelectorAll('.reveal:not(.is-visible)').forEach(el => el.classList.add('is-visible'));
  });
}

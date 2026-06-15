/**
 * Spotlight (⌘K) — Apple-style command palette.
 * Phase 5: "How am I doing?" AI synthesis command added.
 * Nav commands cleaned to match Phase 1 nav (5 items + corners).
 * Reflections + Insights removed from nav; still accessible here directly.
 */

import { navigate } from "../lib/router.js";
import { getAll }   from "../lib/store.js";
import { getToken } from "../lib/auth.js";
import { lastNDays } from "../lib/auraHistory.js";

let isOpen   = false;
let selected = 0;
let query    = "";

// ── API helper (same pattern as every page) ────────────────────────────────
async function api(endpoint, method = "GET", body = null) {
  let token = getToken();
  if (!token) return null;
  try { const p = JSON.parse(token); if (p.token) token = p.token; } catch {}
  token = token.replace(/^"|"$/g, "").replace(/^Bearer\s+/i, "");
  const opts = { method, headers: { Authorization: `Bearer ${token}` } };
  if (body) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
  try {
    const res = await fetch("/api" + endpoint, opts);
    if (res.status === 403) { localStorage.removeItem("lifeos_token"); return null; }
    if (!res.ok) return null;
    return method !== "DELETE" && method !== "PUT" ? await res.json() : { ok: true };
  } catch { return null; }
}

function escapeHtml(s) {
  return String(s || "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}

// ── Commands ───────────────────────────────────────────────────────────────
function getCommands() {
  return [
    // ── Navigation (matches Phase 1 nav exactly) ──
    { id: "nav-today",   label: "Today",         tag: "Go",     run: () => navigate("dashboard") },
    { id: "nav-aura",    label: "Aura",          tag: "Go",     run: () => navigate("aura") },
    { id: "nav-pulse",   label: "Pulse",         tag: "Go",     run: () => navigate("habits") },
    { id: "nav-lines",   label: "Lines",         tag: "Go",     run: () => navigate("lines") },
    { id: "nav-memory",  label: "Memory",        tag: "Go",     run: () => navigate("journal") },
    { id: "nav-wallet",  label: "Wallet",        tag: "Go",     run: () => navigate("treasury") },
    { id: "nav-settings",label: "Settings",      tag: "Go",     run: () => navigate("settings") },
    { id: "nav-reset",   label: "90-Day Reset",  tag: "Go",     run: () => navigate("reset") },
    { id: "nav-yearly",  label: "Yearly Mirror", tag: "Go",     run: () => navigate("yearly_mirror") },

    // ── Quick actions ──
    { id: "act-expense",    label: "Add expense",          tag: "New",    run: () => goWithIntent("treasury",  { type: "addExpense" }) },
    { id: "act-habit",      label: "Add habit",            tag: "New",    run: () => goWithIntent("habits",    { type: "addHabit" }) },
    { id: "act-line",       label: "Add line",             tag: "New",    run: () => goWithIntent("lines",     { type: "addLine" }) },
    { id: "act-journal",    label: "New journal entry",    tag: "New",    run: () => goWithIntent("journal",   { type: "newEntry" }) },
    { id: "act-morning",    label: "Set today's intention",tag: "Ritual", run: () => goWithIntent("dashboard", { type: "morning" }) },
    { id: "act-evening",    label: "Evening reflection",   tag: "Ritual", run: () => goWithIntent("dashboard", { type: "evening" }) },
    { id: "act-share-aura", label: "Share Aura card",      tag: "Action", run: () => goWithIntent("aura",     { type: "shareAura" }) },
    { id: "act-lockscreen", label: "Export lock screen",   tag: "Action", run: () => navigate("settings", new URLSearchParams({ tab: "lockscreen" })) },

    // ── Phase 5: flagship command ──
    { id: "act-how-am-i",   label: "How am I doing?",      tag: "✦ AI",   run: () => openHowAmI() },
  ];
}

function goWithIntent(routeId, intent) {
  sessionStorage.setItem("lifeos.intent", JSON.stringify(intent));
  navigate(routeId);
}

export function consumeIntent() {
  try {
    const raw = sessionStorage.getItem("lifeos.intent");
    if (!raw) return null;
    sessionStorage.removeItem("lifeos.intent");
    return JSON.parse(raw);
  } catch { return null; }
}

// ─────────────────────────────────────────────────────────────────────────────
// "HOW AM I DOING?" — AI synthesis modal
//
// Pulls all available data client-side. Builds a structured plain-text prompt.
// Sends ONE call to Gemini via /api/ai/insight.
// Renders the response in a modal that slides up over the current page.
// No navigation. No page reload. Closes on Escape or backdrop click.
// ─────────────────────────────────────────────────────────────────────────────

const HAI_ID = "hai-modal";

function mountHAIStyles() {
  if (document.getElementById("hai-styles")) return;
  const s = document.createElement("style");
  s.id = "hai-styles";
  s.textContent = `
    .hai-backdrop {
      position: fixed; inset: 0; z-index: 1200;
      background: rgba(0,0,0,0.72);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      display: flex; align-items: flex-end;
      justify-content: center;
      padding: 0 16px 24px;
      opacity: 0;
      transition: opacity 0.22s ease;
    }
    .hai-backdrop.open { opacity: 1; }
    .hai-sheet {
      width: 100%; max-width: 560px;
      background: rgba(14,14,16,0.98);
      border: 1px solid var(--fill-10);
      border-radius: 24px;
      overflow: hidden;
      transform: translateY(24px);
      transition: transform 0.28s cubic-bezier(0.16,1,0.3,1);
      max-height: 80vh;
      display: flex; flex-direction: column;
    }
    .hai-backdrop.open .hai-sheet { transform: translateY(0); }
    .hai-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 18px 20px 14px;
      border-bottom: 1px solid var(--fill-07);
      flex-shrink: 0;
    }
    .hai-title {
      font-size: 13px; font-weight: 600; color: var(--text-primary);
      display: flex; align-items: center; gap: 8px;
    }
    .hai-tag {
      font-size: 10px; font-weight: 600; letter-spacing: 0.08em;
      text-transform: uppercase; padding: 2px 8px; border-radius: 10px;
      background: rgba(129,140,248,0.15); color: #818cf8;
    }
    .hai-close {
      width: 28px; height: 28px; border-radius: 50%;
      border: none; background: var(--fill-07);
      color: var(--text-secondary); cursor: pointer; font-size: 14px;
      display: flex; align-items: center; justify-content: center;
      transition: background 0.14s;
    }
    .hai-close:hover { background: var(--fill-12); }
    .hai-body {
      padding: 22px 22px 24px;
      overflow-y: auto; flex: 1;
      -webkit-overflow-scrolling: touch;
    }
    .hai-loading {
      display: flex; align-items: center; gap: 14px;
      padding: 8px 0;
    }
    .hai-orb {
      width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0;
      background: radial-gradient(circle at 35% 30%, #c4b5fd, #818cf8 50%, #4338ca);
      animation: hai-pulse 1.8s ease-in-out infinite;
    }
    @keyframes hai-pulse {
      0%,100% { opacity: 1; transform: scale(1); }
      50%      { opacity: 0.7; transform: scale(0.94); }
    }
    .hai-loading-text {
      font-size: 14px; color: var(--text-secondary); line-height: 1.5;
    }
    .hai-response {
      font-size: 16px; line-height: 1.75;
      color: var(--text-primary); letter-spacing: -0.005em;
    }
    .hai-response p { margin-bottom: 14px; }
    .hai-response p:last-child { margin-bottom: 0; }
    .hai-meta {
      margin-top: 18px; padding-top: 14px;
      border-top: 1px solid var(--fill-06);
      font-size: 11px; color: var(--text-tertiary);
      display: flex; align-items: center; justify-content: space-between;
    }
    .hai-data-pills { display: flex; gap: 6px; flex-wrap: wrap; }
    .hai-pill {
      font-size: 10px; padding: 2px 8px; border-radius: 10px;
      background: var(--fill-05); color: var(--text-tertiary);
      border: 1px solid var(--fill-07);
    }
    .hai-error {
      font-size: 14px; color: var(--text-secondary); line-height: 1.6;
      padding: 8px 0;
    }
    .hai-retry {
      margin-top: 14px; padding: 9px 18px; border-radius: 12px;
      border: 1px solid var(--fill-10); background: transparent;
      color: var(--text-secondary); font-size: 13px; cursor: pointer;
      font-family: inherit; transition: background 0.14s;
    }
    .hai-retry:hover { background: var(--fill-06); }
  `;
  document.head.appendChild(s);
}

async function openHowAmI() {
  mountHAIStyles();

  // Remove stale instance
  document.getElementById(HAI_ID)?.remove();

  // Build modal
  const backdrop = document.createElement("div");
  backdrop.id = HAI_ID;
  backdrop.className = "hai-backdrop";
  backdrop.innerHTML = `
    <div class="hai-sheet">
      <div class="hai-header">
        <div class="hai-title">
          How am I doing?
          <span class="hai-tag">AI</span>
        </div>
        <button class="hai-close" id="haiClose">✕</button>
      </div>
      <div class="hai-body" id="haiBody">
        <div class="hai-loading">
          <div class="hai-orb"></div>
          <div class="hai-loading-text">Reading your habits, journal, wallet, aura, and lines…</div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  // Animate open
  requestAnimationFrame(() => backdrop.classList.add("open"));

  // Close handlers
  const close = () => {
    backdrop.classList.remove("open");
    setTimeout(() => backdrop.remove(), 280);
  };
  document.getElementById("haiClose")?.addEventListener("click", close);
  backdrop.addEventListener("click", e => { if (e.target === backdrop) close(); });
  document.addEventListener("keydown", function onKey(e) {
    if (e.key === "Escape") { close(); document.removeEventListener("keydown", onKey); }
  });

  // ── Gather data ────────────────────────────────────────────────────
  const [habits, expenses, journals] = await Promise.all([
    api("/habits"),
    api("/expenses"),
    api("/journals"),
  ]);

  const habitsArr   = habits   || [];
  const expensesArr = expenses || [];
  const journalsArr = journals || [];

  // Habit stats
  const today      = new Date();
  const dayOfWeek  = (today.getDay() + 6) % 7; // Mon=0
  const todayDone  = habitsArr.filter(h => (h.weeklyHistory||"")[dayOfWeek] === "1").length;
  const totalHabits = habitsArr.length;
  const maxStreak   = Math.max(0, ...habitsArr.map(h => Number(h.currentStreak||0)));
  const avgStreak   = totalHabits > 0
    ? Math.round(habitsArr.reduce((s,h) => s+Number(h.currentStreak||0),0) / totalHabits)
    : 0;

  // Journal stats (last 7 days)
  const cutoff7 = Date.now() - 7 * 86400000;
  const recentJournals = journalsArr.filter(j => {
    const d = new Date(j.entry_date || j.entryDate || j.date || j.createdAt || 0).getTime();
    return d >= cutoff7;
  });
  const moodLabels = { 1:"Heavy", 2:"Low", 3:"Steady", 4:"Good", 5:"Radiant" };
  const avgMood = recentJournals.length
    ? Math.round(recentJournals.reduce((s,j) => s+Number(j.mood||3),0) / recentJournals.length)
    : null;
  const lastJournal = journalsArr[0];
  const daysSinceJournal = lastJournal
    ? Math.floor((Date.now() - new Date(lastJournal.entry_date || lastJournal.entryDate || lastJournal.date || lastJournal.createdAt || 0).getTime()) / 86400000)
    : null;

  // Expense stats (this month)
  const monthKey = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}`;
  const thisMonthExp = expensesArr.filter(e => (e.date||"").startsWith(monthKey));
  const monthSpend   = thisMonthExp.reduce((s,e) => s+Number(e.amount||0), 0);
  const income       = Number(localStorage.getItem("lifeos_wallet_income") || 0);

  // Aura history (last 7 days)
  const aura7    = lastNDays(7).filter(d => d.avg != null);
  const auraAvg  = aura7.length
    ? Math.round(aura7.reduce((s,d) => s+d.avg, 0) / aura7.length)
    : null;
  const auraTrend = aura7.length >= 4
    ? (() => {
        const half = Math.floor(aura7.length / 2);
        const older  = aura7.slice(0, half).reduce((s,d)=>s+d.avg,0)/half;
        const recent = aura7.slice(half).reduce((s,d)=>s+d.avg,0)/(aura7.length-half);
        return recent > older + 5 ? "rising" : recent < older - 5 ? "falling" : "stable";
      })()
    : null;

  // Lines (localStorage)
  let linesKept = null, linesTotal = null;
  try {
    const raw = JSON.parse(localStorage.getItem("lifeos_lines") || "{}");
    const defs = raw.definitions || [];
    const log  = raw.log || {};
    const todayISO = today.toISOString().slice(0,10);
    const todayLog = log[todayISO] || {};
    linesTotal = defs.length;
    linesKept  = Object.values(todayLog).filter(v => v==="kept").length;
  } catch {}

  // Reflections (localStorage)
  let morningSet = false, eveningAnswered = null;
  try {
    const raw = JSON.parse(localStorage.getItem("lifeos_reflections") || "{}");
    const todayISO = today.toISOString().slice(0,10);
    const todayR   = raw[todayISO] || {};
    morningSet      = !!todayR.morning;
    eveningAnswered = todayR.evening != null ? Boolean(todayR.evening) : null;
  } catch {}

  // ── Build prompt ───────────────────────────────────────────────────
  // Structured plain-text. Concise. Real numbers. No fluff.
  const parts = [];

  parts.push(`Today: ${today.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"})}.`);

  if (totalHabits > 0) {
    parts.push(`Habits: ${todayDone} of ${totalHabits} done today. Max streak ${maxStreak} days. Average streak ${avgStreak} days.`);
  } else {
    parts.push("Habits: none tracked yet.");
  }

  if (recentJournals.length > 0) {
    parts.push(`Journal: ${recentJournals.length} ${recentJournals.length===1?"entry":"entries"} in the last 7 days.${avgMood ? ` Average mood: ${moodLabels[avgMood]}.` : ""}`);
  } else if (daysSinceJournal !== null) {
    parts.push(`Journal: last entry was ${daysSinceJournal} day${daysSinceJournal===1?"":"s"} ago. Nothing written this week.`);
  } else {
    parts.push("Journal: no entries yet.");
  }

  if (auraAvg !== null) {
    parts.push(`Aura: ${auraAvg}% average this week${auraTrend ? `, ${auraTrend}` : ""}.`);
  }

  if (monthSpend > 0) {
    const pctStr = income > 0 ? ` (${Math.round((monthSpend/income)*100)}% of income)` : "";
    parts.push(`Wallet: ₹${Math.round(monthSpend).toLocaleString("en-IN")} spent this month${pctStr}.`);
  } else {
    parts.push("Wallet: nothing logged this month.");
  }

  if (linesTotal !== null && linesTotal > 0) {
    parts.push(`Lines: ${linesKept} of ${linesTotal} kept today.`);
  }

  if (morningSet) {
    parts.push(`Reflection: morning intention set.${eveningAnswered === true ? " Evening: Yes." : eveningAnswered === false ? " Evening: No." : " Evening not answered yet."}`);
  } else {
    parts.push("Reflection: morning intention not set today.");
  }

  const dataContext = parts.join(" ");

  const prompt = `You are a personal life coach for someone who uses an app called Life OS to track their habits, journal, wallet, aura (wellbeing score), and personal commitments (Lines).

Here is their data right now:
${dataContext}

Write a 2-3 paragraph synthesis of how they are actually doing. Be honest, specific, and use the numbers. Notice patterns — what's consistent, what's slipping, what the data suggests about their state right now. Don't just list the numbers back. Say something true and useful that they might not have noticed themselves. Keep it under 120 words. Don't use bullet points. Don't be overly positive. Talk directly to them.`;

  // ── Call Gemini ────────────────────────────────────────────────────
  const bodyEl = document.getElementById("haiBody");
  if (!bodyEl) return;

  // Build data pills for the footer
  const pills = [
    totalHabits > 0   && `${totalHabits} habits`,
    recentJournals.length > 0 && `${recentJournals.length} journal entries`,
    auraAvg !== null  && `${auraAvg}% aura`,
    monthSpend > 0    && `₹${Math.round(monthSpend).toLocaleString("en-IN")} spent`,
    linesTotal > 0    && `${linesTotal} lines`,
  ].filter(Boolean);

  try {
    const result = await api("/ai/insight", "POST", { prompt });
    const text   = result?.text || result?.insight || result?.content || "";

    if (!text || !bodyEl.isConnected) return;

    // Format paragraphs
    const paragraphs = text.trim().split(/\n+/).filter(Boolean);
    const formatted  = paragraphs.map(p => `<p>${escapeHtml(p)}</p>`).join("");

    bodyEl.innerHTML = `
      <div class="hai-response">${formatted}</div>
      <div class="hai-meta">
        <div class="hai-data-pills">
          ${pills.map(p => `<span class="hai-pill">${escapeHtml(p)}</span>`).join("")}
        </div>
        <span>Gemini · ${new Date().toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})}</span>
      </div>
    `;
  } catch {
    if (!bodyEl.isConnected) return;
    bodyEl.innerHTML = `
      <div class="hai-error">
        Couldn't reach Gemini right now. Your data was gathered — try again in a moment.
        <br><br>
        <strong>Here's what I had:</strong><br>
        <span style="color:var(--text-tertiary);font-size:13px;line-height:1.7;">${escapeHtml(dataContext)}</span>
      </div>
      <button class="hai-retry" id="haiRetry">Try again</button>
    `;
    document.getElementById("haiRetry")?.addEventListener("click", () => {
      backdrop.remove();
      openHowAmI();
    });
  }
}

// ── Spotlight core (unchanged structure, updated content) ──────────────────

function ensureMounted() {
  if (document.getElementById("spotlightOverlay")) return;
  const wrap = document.createElement("div");
  wrap.innerHTML = `
    <div id="spotlightOverlay" class="spotlight-overlay" data-open="false" aria-hidden="true" role="dialog" aria-label="Spotlight">
      <div class="spotlight-panel">
        <input id="spotlightInput" class="spotlight-input" placeholder="Search or capture…" autocomplete="off" spellcheck="false" />
        <div id="spotlightResults" class="spotlight-results"></div>
      </div>
    </div>
  `;
  document.body.appendChild(wrap.firstElementChild);
}

function setOpen(next) {
  ensureMounted();
  isOpen = next;
  const overlay = document.getElementById("spotlightOverlay");
  const input   = document.getElementById("spotlightInput");
  if (!overlay) return;
  overlay.dataset.open = String(isOpen);
  overlay.setAttribute("aria-hidden", isOpen ? "false" : "true");
  if (isOpen) {
    selected = 0; query = "";
    if (input) { input.value = ""; setTimeout(() => input.focus(), 0); }
    renderResults();
  } else {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
}

export function closeCommandPalette() { setOpen(false); }

function fuzzyMatch(label, q) {
  if (!q) return true;
  return label.toLowerCase().includes(q.toLowerCase());
}

function getRecents() {
  try {
    const s = getAll?.() || {};
    const out = [];
    if (s.journal?.[0]) out.push({
      id: `r-j-${s.journal[0].id}`,
      label: `Open: ${s.journal[0].title}`,
      tag: "Recent",
      run: () => navigate("journal"),
    });
    return out.slice(0, 2);
  } catch { return []; }
}

function getFiltered() {
  const all = getCommands();
  const filtered = all.filter(c => fuzzyMatch(c.label, query));
  if (!query) {
    const recents = getRecents();
    return [...recents, ...filtered].slice(0, 10);
  }
  return filtered.slice(0, 10);
}

function renderResults() {
  const root = document.getElementById("spotlightResults");
  if (!root) return;
  const items = getFiltered();
  if (!items.length) {
    root.innerHTML = `<div style="padding:18px 14px;color:var(--text-tertiary);font-size:13px;">No matches.</div>`;
    return;
  }
  root.innerHTML = items.map((cmd, i) => `
    <div class="spotlight-row ${i === selected ? "is-selected" : ""}" data-cmd-id="${escapeHtml(cmd.id)}">
      <span class="label">${escapeHtml(cmd.label)}</span>
      <span class="tag">${escapeHtml(cmd.tag || "")}</span>
    </div>
  `).join("");
}

function runSelected() {
  const items = getFiltered();
  const cmd   = items[selected];
  if (!cmd) return;
  setOpen(false);
  cmd.run?.();
}

export function initCommandPaletteOnce() {
  ensureMounted();

  document.addEventListener("keydown", (e) => {
    // ⌘K / Ctrl+K — open spotlight
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault(); setOpen(true); return;
    }
    if (!isOpen) return;
    if (e.key === "Escape")    { e.preventDefault(); setOpen(false); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); selected = Math.min(getFiltered().length-1, selected+1); renderResults(); return; }
    if (e.key === "ArrowUp")   { e.preventDefault(); selected = Math.max(0, selected-1); renderResults(); return; }
    if (e.key === "Enter")     { e.preventDefault(); runSelected(); return; }
  });

  document.addEventListener("click", (e) => {
    const action = e.target.closest("[data-action]")?.getAttribute("data-action");
    if (action === "command-open")  { e.preventDefault(); setOpen(true);  return; }
    if (action === "command-close") { e.preventDefault(); setOpen(false); return; }

    const overlay = document.getElementById("spotlightOverlay");
    if (isOpen && e.target === overlay) { setOpen(false); return; }

    const row = e.target.closest("[data-cmd-id]");
    if (row) {
      const id  = row.getAttribute("data-cmd-id");
      const cmd = [...getCommands(), ...getRecents()].find(c => c.id === id);
      if (cmd) { setOpen(false); cmd.run?.(); }
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target?.id !== "spotlightInput") return;
    query    = String(e.target.value || "");
    selected = 0;
    renderResults();
  });
}

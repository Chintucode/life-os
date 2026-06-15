// wrapped.js — "Aura, monthly": a Spotify-Wrapped-style month in review.
// One shareable card summarising the month, with the change-vs-last-month as
// the headline and an AI-written recap. Share as a PNG to any social app.
// Route: #/wrapped (optionally ?m=YYYY-MM)
import { navigate } from "../lib/router.js";
import { getToken } from "../lib/auth.js";
import { presetForScores, vibeFromScores, gradientCSS } from "../lib/orb.js";
import { getAll as auraAll } from "../lib/auraHistory.js";
import { getAll as linesAll } from "../lib/lines.js";
import { getAll as reflAll } from "../lib/reflections.js";

async function api(endpoint, method = "GET", body = null) {
  let token = getToken();
  if (!token) return null;
  try { const p = JSON.parse(token); if (p.token) token = p.token; } catch {}
  token = token.replace(/^"|"$/g, "").replace(/^Bearer\s+/i, "");
  const opts = { method, headers: { Authorization: `Bearer ${token}` } };
  if (body) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
  try {
    const res = await fetch("/api" + endpoint, opts);
    if (!res.ok) return null;
    try { return await res.json(); } catch { return { ok: true }; }
  } catch { return null; }
}

function escapeHtml(s) { return String(s || "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"); }
function fmtINR(n) { return "₹" + Math.round(Number(n || 0)).toLocaleString("en-IN"); }
const MOOD_LABELS = ["Heavy", "Low", "Steady", "Good", "Radiant"];
const CAT_LABEL = { food:"Food", transport:"Transport", housing:"Housing", clothes:"Clothing", electronics:"Electronics", health:"Health", savings:"Savings", random:"Other" };

function thisMonthKey() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; }
function shiftMonthKey(key, delta) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, (m - 1) + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
}
function monthLabel(key) {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}
function inMonth(dateStr, key) { return String(dateStr || "").slice(0, 7) === key; }

// ── Stats ────────────────────────────────────────────────────────────
function computeMonth(data, key) {
  const { habits, journals, expenses, aura, lines, refl } = data;

  // Aura
  const auraEntries = Object.entries(aura).filter(([d]) => inMonth(d, key)).map(([d, v]) => ({ date: d, ...v }));
  const auraAvg = auraEntries.length ? Math.round(auraEntries.reduce((s, x) => s + (x.avg || 0), 0) / auraEntries.length) : 0;
  const best = auraEntries.length ? auraEntries.reduce((b, x) => (x.avg > b.avg ? x : b)) : null;

  // Journals
  const js = (journals || []).filter(j => inMonth(j.entry_date || j.entryDate || j.date, key));
  const moodDist = [0,0,0,0,0];
  js.forEach(j => { const m = Number(j.mood || 3); if (m >= 1 && m <= 5) moodDist[m-1]++; });
  const dominantMood = js.length ? moodDist.indexOf(Math.max(...moodDist)) + 1 : 3;

  // Expenses
  const es = (expenses || []).filter(e => inMonth(e.date, key));
  const totalSpent = es.reduce((s, e) => s + Number(e.amount || 0), 0);
  const byCat = {};
  es.forEach(e => { const c = e.category || "random"; byCat[c] = (byCat[c] || 0) + Number(e.amount || 0); });
  const topCat = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];

  // Lines
  let kept = 0, broke = 0;
  Object.entries(lines.log || {}).forEach(([d, day]) => {
    if (!inMonth(d, key)) return;
    Object.values(day).forEach(v => { if (v === "kept") kept++; else if (v === "broke") broke++; });
  });
  const lineRate = (kept + broke) ? Math.round((kept / (kept + broke)) * 100) : null;

  // Reflections
  const reflRows = Object.entries(refl).filter(([d]) => inMonth(d, key) && refl[d]?.evening != null);
  const yes = reflRows.filter(([d]) => refl[d].evening === 1).length;
  const yesRate = reflRows.length ? Math.round((yes / reflRows.length) * 100) : null;

  // Days active = union of any dated activity
  const active = new Set();
  auraEntries.forEach(a => active.add(a.date));
  js.forEach(j => active.add(String(j.entry_date || j.entryDate || j.date).slice(0,10)));
  es.forEach(e => active.add(String(e.date).slice(0,10)));
  Object.keys(lines.log || {}).forEach(d => inMonth(d, key) && active.add(d));
  reflRows.forEach(([d]) => active.add(d));

  // Habits — only the current streak is reliably available (no per-day history)
  const longestStreak = (habits || []).reduce((m, h) => Math.max(m, Number(h.currentStreak || 0)), 0);
  const streakName = (habits || []).find(h => Number(h.currentStreak || 0) === longestStreak && longestStreak > 0)?.name || null;

  // Month score → vibe + orb gradient (aura if present, else a behaviour blend)
  let score = auraAvg;
  if (!auraEntries.length) {
    const parts = [];
    if (lineRate != null) parts.push(lineRate);
    if (yesRate != null)  parts.push(yesRate);
    if (js.length)        parts.push(Math.min(100, js.length * 6));
    score = parts.length ? Math.round(parts.reduce((s, v) => s + v, 0) / parts.length) : 0;
  }

  return {
    key, label: monthLabel(key),
    daysActive: active.size,
    auraAvg, bestDay: best,
    journalCount: js.length, dominantMood, dominantMoodLabel: MOOD_LABELS[dominantMood-1],
    totalSpent, topCategory: topCat ? topCat[0] : null, topCategoryAmount: topCat ? topCat[1] : 0,
    kept, broke, lineRate,
    yesRate, reflCount: reflRows.length,
    longestStreak, streakName,
    score,
    vibe: vibeFromScores({ dis: score, min: score, int: score }),
  };
}

function delta(cur, prev) {
  if (prev == null || cur == null) return null;
  if (prev === 0) return cur > 0 ? null : 0; // avoid div-by-zero / inflation
  return Math.round(((cur - prev) / prev) * 100);
}

// ── State ────────────────────────────────────────────────────────────
let _data = null;
let _key = thisMonthKey();
let _recap = "";
let _stats = null; // the stats currently shown (server-authoritative when available)

// Map the server's complete stats (includes the habit-completion log) into the
// shape the card renders. This is the source of truth; computeMonth() is only a
// client-side fallback when the server is unreachable.
function normalizeServer(srv, label) {
  if (!srv) return null;
  return {
    label,
    daysActive: srv.daysActive ?? 0,
    auraAvg: srv.averageAura ?? 0,
    bestDay: srv.bestDay ? { avg: srv.bestDayAura ?? 0, date: srv.bestDay } : null,
    journalCount: srv.journalEntries ?? 0,
    dominantMoodLabel: srv.dominantMood ?? "Steady",
    totalSpent: srv.spent ?? 0,
    topCategory: srv.topCategory ?? null, // already a display label from the server
    kept: null, broke: null,
    lineRate: srv.linesHeldPct ?? null,
    yesRate: srv.intentionYesPct ?? null,
    longestStreak: srv.longestStreak ?? 0,
    streakName: srv.streakHabit ?? null,
    habitCheckins: srv.habitCheckins ?? 0,
    score: srv.score ?? 0,
    vibe: { word: srv.vibe || vibeFromScores({ dis: srv.score, min: srv.score, int: srv.score }).word },
  };
}

// ── Page ─────────────────────────────────────────────────────────────
export const wrappedPage = {
  id: "wrapped",
  title: "Life OS — Month in Review",

  render({ params } = {}) {
    _key = (params && params.get && params.get("m")) || thisMonthKey();
    return `
      <style>
        .mw-wrap { max-width: 560px; margin: 0 auto; }
        .mw-orb {
          width: 150px; height: 150px; border-radius: 50%; margin: 0 auto 28px;
          box-shadow: 0 0 90px var(--orb-glow, rgba(129,140,248,0.45)), inset -18px -22px 44px rgba(0,0,0,0.45);
          animation: mw-bloom 0.9s var(--ease-out) both;
        }
        @keyframes mw-bloom { 0%{transform:scale(0.4);opacity:0;} 100%{transform:scale(1);opacity:1;} }
        .mw-stat-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .mw-stat {
          background: var(--bg-elev-1); border: 1px solid var(--line-hairline);
          border-radius: var(--r-lg); padding: 20px;
        }
        .mw-stat .n { font-size: 30px; font-weight: 650; letter-spacing: -0.02em; color: var(--text-primary); font-variant-numeric: tabular-nums; }
        .mw-stat .l { font-size: 12px; color: var(--text-tertiary); margin-top: 4px; }
        .mw-stat .d { font-size: 12px; font-weight: 600; margin-top: 6px; }
        .mw-up { color: var(--success); } .mw-down { color: var(--danger); } .mw-flat { color: var(--text-quaternary); }
        /* Coach */
        .mw-coach { margin-top: 40px; border-top: 1px solid var(--line-hairline); padding-top: 32px; }
        .mw-coach-letter {
          background: var(--bg-elev-1); border: 1px solid var(--line-hairline);
          border-radius: var(--r-lg); padding: 24px 26px; font-size: 16px; line-height: 1.7;
          color: var(--text-secondary); white-space: pre-wrap;
        }
        .mw-coach-letter b, .mw-coach-letter strong { color: var(--text-primary); }
        .mw-thread { display: flex; flex-direction: column; gap: 10px; margin-top: 16px; }
        .mw-msg { max-width: 86%; padding: 12px 16px; border-radius: 16px; font-size: 14px; line-height: 1.55; }
        .mw-msg.user { align-self: flex-end; background: var(--aurora-glow-soft); color: var(--text-primary); border-bottom-right-radius: 5px; }
        .mw-msg.coach { align-self: flex-start; background: var(--bg-elev-1); border: 1px solid var(--line-hairline); color: var(--text-secondary); border-bottom-left-radius: 5px; }
        .mw-ask { display: flex; gap: 8px; margin-top: 16px; }
        .mw-ask input {
          flex: 1; background: var(--fill-04); border: 1px solid var(--line-soft); border-radius: 999px;
          padding: 12px 18px; color: var(--text-primary); font-size: 14px; font-family: inherit; outline: none;
        }
        .mw-ask input:focus { border-color: var(--aurora-2); }
        .mw-ask button {
          flex-shrink: 0; width: 46px; border-radius: 50%; border: none; background: var(--aurora-2); color: #fff;
          cursor: pointer; display: grid; place-items: center;
        }
        .mw-ask button:disabled { opacity: 0.5; cursor: default; }
        .mw-nav-btn {
          width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--line-hairline);
          background: transparent; color: var(--text-secondary); cursor: pointer; display: grid; place-items: center;
          transition: all 0.2s var(--ease-out);
        }
        .mw-nav-btn:hover:not(:disabled) { background: var(--fill-06); color: var(--text-primary); }
        .mw-nav-btn:disabled { opacity: 0.3; cursor: default; }
      </style>

      <section class="mw-wrap fade-in-up">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:32px;">
          <button class="mw-nav-btn" id="mwPrev" aria-label="Previous month">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 12L6 8l4-4"/></svg>
          </button>
          <div class="eyebrow" id="mwLabel" style="font-size:12px;">Month in review</div>
          <button class="mw-nav-btn" id="mwNext" aria-label="Next month">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4l4 4-4 4"/></svg>
          </button>
        </div>

        <div id="mwCard" style="text-align:center;">
          <div style="padding:60px 0;color:var(--text-tertiary);">Computing your month…</div>
        </div>

        <div id="mwCoach" class="mw-coach" style="display:none;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;flex-wrap:wrap;">
            <div class="eyebrow">A note from your coach</div>
            <div style="display:flex;align-items:center;gap:12px;">
              <span class="t-meta" id="mwAnalyzed" style="font-size:11px;"></span>
              <button class="btn-link" id="mwReanalyze" style="font-size:12px;color:var(--aurora-1);">↻ Re-analyze</button>
            </div>
          </div>
          <div class="mw-coach-letter" id="mwLetter"><span class="t-dim">Your coach is reading your month…</span></div>
          <div class="mw-thread" id="mwThread"></div>
          <div class="mw-ask">
            <input id="mwAskInput" type="text" placeholder="Ask your coach about this month…" autocomplete="off">
            <button id="mwAskSend" aria-label="Ask">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </button>
          </div>
        </div>

        <div style="display:flex;gap:10px;margin-top:28px;">
          <button class="btn-primary" id="mwShare" style="flex:1;justify-content:center;padding:13px;">Share my month</button>
          <button class="btn-ghost" id="mwToday" style="padding:13px 18px;" data-nav="dashboard">Done</button>
        </div>
        <button class="btn-link" id="mwEmail" style="display:block;margin:16px auto 0;font-size:12px;color:var(--text-tertiary);">Email this card to me</button>
      </section>

      <!-- Off-screen 1080×1920 share card -->
      <div id="mwShareCard" style="position:absolute;left:-9999px;top:-9999px;width:1080px;height:1920px;background:#0a0a0a;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display',Inter,sans-serif;padding:140px 90px;display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;"></div>
    `;
  },

  async afterRender({ params } = {}) {
    _key = (params && params.get && params.get("m")) || _key || thisMonthKey();

    const [habits, journals, expenses] = await Promise.all([
      api("/habits"), api("/journals"), api("/expenses"),
    ]);
    _data = {
      habits: habits || [], journals: journals || [], expenses: expenses || [],
      aura: auraAll() || {}, lines: linesAll() || { log:{} }, refl: reflAll() || {},
    };

    await renderMonth();

    document.getElementById("mwPrev")?.addEventListener("click", () => { _key = shiftMonthKey(_key, -1); renderMonth(); });
    document.getElementById("mwNext")?.addEventListener("click", () => {
      if (_key >= thisMonthKey()) return;
      _key = shiftMonthKey(_key, 1); renderMonth();
    });
    document.getElementById("mwToday")?.addEventListener("click", () => navigate("dashboard"));
    document.getElementById("mwShare")?.addEventListener("click", shareCard);
    document.getElementById("mwAskSend")?.addEventListener("click", askCoach);
    document.getElementById("mwAskInput")?.addEventListener("keydown", (e) => { if (e.key === "Enter") askCoach(); });
    document.getElementById("mwReanalyze")?.addEventListener("click", reanalyze);
    document.getElementById("mwEmail")?.addEventListener("click", async (e) => {
      const btn = e.target;
      btn.textContent = "Sending…"; btn.disabled = true;
      const res = await api(`/month-card/send-test?m=${_key}`, "POST");
      btn.disabled = false;
      btn.textContent = res?.ok ? "Sent ✓ — check your inbox"
        : "Couldn't send — set RESEND_API_KEY and an account email";
      setTimeout(() => { btn.textContent = "Email this card to me"; }, 3500);
    });
  },
};

async function renderMonth() {
  // Server stats are authoritative (they include the habit-completion log and
  // every domain). Fall back to a client-side compute only if the call fails.
  let stats, prev;
  const srv = await api(`/month-card/stats?m=${_key}`);
  if (srv?.stats) {
    stats = normalizeServer(srv.stats, monthLabel(_key));
    prev  = normalizeServer(srv.prevStats, monthLabel(shiftMonthKey(_key, -1)));
  } else {
    stats = computeMonth(_data, _key);
    prev  = computeMonth(_data, shiftMonthKey(_key, -1));
    stats.habitCheckins = 0; prev.habitCheckins = 0;
  }
  _stats = stats;
  const card = document.getElementById("mwCard");
  const label = document.getElementById("mwLabel");
  const nextBtn = document.getElementById("mwNext");
  if (label) label.textContent = `${stats.label} · in review`;
  if (nextBtn) nextBtn.disabled = _key >= thisMonthKey();

  // Orb color from the month's vibe
  const grad = gradientCSS({ dis: stats.score, min: stats.score, int: stats.score });
  const preset = presetForScores({ dis: stats.score, min: stats.score, int: stats.score });

  const dlt = (cur, prv, suffix = "%", goodUp = true) => {
    const d = delta(cur, prv);
    if (d == null || d === 0) return `<div class="d mw-flat">—</div>`;
    const up = d > 0;
    const good = goodUp ? up : !up;
    return `<div class="d ${good ? "mw-up" : "mw-down"}">${up ? "▴" : "▾"} ${Math.abs(d)}${suffix} vs ${prev.label.split(" ")[0]}</div>`;
  };

  const empty = stats.daysActive === 0;

  card.innerHTML = `
    <div class="mw-orb" style="background:${grad};"></div>
    <div class="eyebrow" style="margin-bottom:10px;">${escapeHtml(stats.label)}</div>
    <h1 class="t-display" style="font-size:clamp(44px,9vw,68px);margin-bottom:14px;">${escapeHtml(stats.vibe.word)}</h1>
    <p class="t-body" id="mwRecap" style="max-width:440px;margin:0 auto 30px;min-height:48px;">
      ${empty ? "A quiet month — nothing logged yet. Show up a few days and your card fills in." : `<span class="t-dim">Writing your recap…</span>`}
    </p>

    ${empty ? "" : `
    <div class="mw-stat-grid" style="text-align:left;">
      <div class="mw-stat"><div class="n">${stats.daysActive}</div><div class="l">days you showed up</div>${dlt(stats.daysActive, prev.daysActive)}</div>
      <div class="mw-stat"><div class="n">${stats.auraAvg || "—"}${stats.auraAvg?"%":""}</div><div class="l">average aura</div>${dlt(stats.auraAvg, prev.auraAvg)}</div>
      <div class="mw-stat"><div class="n">${stats.journalCount}</div><div class="l">journal entries · mostly ${escapeHtml(stats.dominantMoodLabel.toLowerCase())}</div>${dlt(stats.journalCount, prev.journalCount)}</div>
      ${stats.habitCheckins > 0 ? `<div class="mw-stat"><div class="n">${stats.habitCheckins}</div><div class="l">habit check-ins</div>${dlt(stats.habitCheckins, prev.habitCheckins)}</div>` : ""}
      <div class="mw-stat"><div class="n">${stats.longestStreak || "—"}${stats.longestStreak?"d":""}</div><div class="l">longest streak${stats.streakName ? " · " + escapeHtml(stats.streakName) : ""}</div></div>
      ${stats.totalSpent > 0 ? `<div class="mw-stat"><div class="n">${fmtINR(stats.totalSpent)}</div><div class="l">spent${stats.topCategory ? " · most on " + escapeHtml(CAT_LABEL[stats.topCategory]||stats.topCategory) : ""}</div>${dlt(stats.totalSpent, prev.totalSpent, "%", false)}</div>` : ""}
      ${stats.lineRate != null ? `<div class="mw-stat"><div class="n">${stats.lineRate}%</div><div class="l">lines held${stats.kept != null ? " · " + stats.kept + " of " + (stats.kept+stats.broke) : ""}</div>${dlt(stats.lineRate, prev.lineRate)}</div>` : ""}
      ${stats.yesRate != null ? `<div class="mw-stat"><div class="n">${stats.yesRate}%</div><div class="l">days that became what you wanted</div>${dlt(stats.yesRate, prev.yesRate)}</div>` : ""}
      ${stats.bestDay ? `<div class="mw-stat"><div class="n">${stats.bestDay.avg}%</div><div class="l">best day · ${new Date(stats.bestDay.date).toLocaleDateString("en-US",{month:"short",day:"numeric"})}</div></div>` : ""}
    </div>`}
  `;

  // Set the orb's preset glow so the bloom matches the gradient
  const orb = card.querySelector(".mw-orb");
  if (orb) orb.style.boxShadow = `0 0 90px ${preset.glow}, inset -18px -22px 44px rgba(0,0,0,0.45)`;

  // Coach letter + thread (server-generated & stored). Skip for empty months.
  const coachEl = document.getElementById("mwCoach");
  if (empty) {
    if (coachEl) coachEl.style.display = "none";
    _recap = "";
  } else {
    if (coachEl) coachEl.style.display = "block";
    loadCoach(stats);
  }
}

// ── Coach ────────────────────────────────────────────────────────────
function firstSentences(text, n = 2) {
  const parts = String(text || "").split(/(?<=[.!?])\s+/);
  return parts.slice(0, n).join(" ").trim();
}

function relAgo(iso) {
  if (!iso) return "";
  const ms = Date.now() - new Date(iso).getTime();
  if (isNaN(ms)) return "";
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return "analyzed just now";
  if (mins < 60) return `analyzed ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `analyzed ${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `analyzed ${days}d ago`;
}

async function loadCoach(stats) {
  const letterEl = document.getElementById("mwLetter");
  const threadEl = document.getElementById("mwThread");
  const recapEl  = document.getElementById("mwRecap");
  const whenEl   = document.getElementById("mwAnalyzed");
  if (letterEl) letterEl.innerHTML = `<span class="t-dim">Your coach is reading your month…</span>`;
  if (threadEl) threadEl.innerHTML = "";
  if (whenEl) whenEl.textContent = "";

  const res = await api(`/coach?m=${_key}`);
  const letter = res?.letter || localRecap(stats);
  if (letterEl) letterEl.textContent = letter;
  if (whenEl) whenEl.textContent = relAgo(res?.analyzedAt);
  _recap = firstSentences(letter, 2);              // for the share card
  if (recapEl) recapEl.textContent = _recap;
  (res?.messages || []).forEach(m => appendMsg(m.role, m.content));
}

async function reanalyze() {
  const btn = document.getElementById("mwReanalyze");
  const letterEl = document.getElementById("mwLetter");
  const whenEl = document.getElementById("mwAnalyzed");
  if (!confirm("Re-analyze this month with the AI?\n\nThis uses one AI call and rewrites the reflection with your latest data.")) return;
  if (btn) { btn.disabled = true; btn.textContent = "Analyzing…"; }
  if (letterEl) letterEl.innerHTML = `<span class="t-dim">Re-reading your month…</span>`;

  const res = await api("/coach/reanalyze", "POST", { m: _key });
  if (res?.letter) {
    if (letterEl) letterEl.textContent = res.letter;
    if (whenEl) whenEl.textContent = relAgo(res.analyzedAt);
    _recap = firstSentences(res.letter, 2);
    const recapEl = document.getElementById("mwRecap");
    if (recapEl) recapEl.textContent = _recap;
  } else {
    // Server kept the old letter; restore it and tell the user why.
    await loadCoach(_stats || {});
    if (whenEl) whenEl.textContent = "AI busy / quota reached — try later";
  }
  if (btn) { btn.disabled = false; btn.textContent = "↻ Re-analyze"; }
}

function appendMsg(role, content) {
  const threadEl = document.getElementById("mwThread");
  if (!threadEl) return;
  const div = document.createElement("div");
  div.className = `mw-msg ${role === "user" ? "user" : "coach"}`;
  div.textContent = content;
  threadEl.appendChild(div);
}

async function askCoach() {
  const input = document.getElementById("mwAskInput");
  const btn = document.getElementById("mwAskSend");
  const q = input?.value.trim();
  if (!q) return;
  input.value = "";
  appendMsg("user", q);
  if (btn) btn.disabled = true;
  const thinking = document.createElement("div");
  thinking.className = "mw-msg coach"; thinking.innerHTML = `<span class="t-dim">…</span>`;
  document.getElementById("mwThread")?.appendChild(thinking);

  const res = await api("/coach/ask", "POST", { m: _key, question: q });
  thinking.remove();
  appendMsg("coach", res?.reply || "I couldn't reach my thoughts just now — try again in a moment.");
  if (btn) btn.disabled = false;
  document.getElementById("mwThread")?.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// Local fallback recap if AI is unavailable.
function localRecap(s) {
  const bits = [];
  if (s.daysActive) bits.push(`You showed up ${s.daysActive} day${s.daysActive===1?"":"s"} this month`);
  if (s.longestStreak >= 3) bits.push(`with a ${s.longestStreak}-day streak going`);
  if (s.journalCount) bits.push(`wrote ${s.journalCount} journal ${s.journalCount===1?"entry":"entries"}`);
  if (s.lineRate != null) bits.push(`and held your lines ${s.lineRate}% of the time`);
  return bits.length ? bits.join(", ").replace(/,([^,]*)$/, ", and$1") + "." : "A fresh month, ready to be written.";
}

// ── Share as PNG ─────────────────────────────────────────────────────
async function shareCard() {
  const btn = document.getElementById("mwShare");
  if (btn) { btn.disabled = true; btn.textContent = "Preparing…"; }
  const stats = _stats || computeMonth(_data, _key); // same numbers the card shows
  const preset = presetForScores({ dis: stats.score, min: stats.score, int: stats.score });
  const card = document.getElementById("mwShareCard");

  const big = (n, l) => `<div style="margin-bottom:36px;"><div style="font-size:84px;font-weight:600;letter-spacing:-0.02em;line-height:1;">${n}</div><div style="font-size:26px;color:#a1a1a6;margin-top:10px;">${l}</div></div>`;
  const rows = [];
  if (stats.daysActive) rows.push(big(stats.daysActive, "days you showed up"));
  if (stats.habitCheckins) rows.push(big(stats.habitCheckins, "habit check-ins"));
  if (stats.auraAvg) rows.push(big(stats.auraAvg + "%", "average aura"));
  if (stats.journalCount) rows.push(big(stats.journalCount, `journal entries · mostly ${stats.dominantMoodLabel.toLowerCase()}`));
  if (stats.longestStreak >= 3) rows.push(big(stats.longestStreak + " days", "longest streak"));

  card.innerHTML = `
    <div style="font-size:26px;letter-spacing:0.18em;text-transform:uppercase;color:#a1a1a6;">Life OS · ${escapeHtml(stats.label)}</div>
    <div style="text-align:center;">
      <div style="width:420px;height:420px;border-radius:50%;background:${gradientCSS({dis:stats.score,min:stats.score,int:stats.score})};box-shadow:0 0 180px ${preset.glow},inset -40px -50px 80px rgba(0,0,0,0.5);margin:0 auto 56px;"></div>
      <div style="font-size:104px;font-weight:600;letter-spacing:-0.035em;line-height:1;margin-bottom:34px;">${escapeHtml(stats.vibe.word)}</div>
      <div style="font-size:30px;color:#c7c7cc;line-height:1.5;max-width:840px;margin:0 auto;">${escapeHtml(_recap || localRecap(stats))}</div>
    </div>
    <div style="display:flex;justify-content:space-around;border-top:1px solid rgba(255,255,255,0.10);padding-top:48px;">
      ${rows.slice(0,3).join("")}
    </div>
    <div style="text-align:center;font-size:22px;color:#6e6e73;letter-spacing:0.05em;">life-os · your month, in one card</div>
  `;

  try {
    if (!window.html2canvas) {
      await new Promise((res, rej) => {
        const sc = document.createElement("script");
        sc.src = "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js";
        sc.onload = res; sc.onerror = rej; document.head.appendChild(sc);
      });
    }
    const canvas = await window.html2canvas(card, { backgroundColor: "#0a0a0a", scale: 2 });
    await new Promise(resolve => canvas.toBlob(async (blob) => {
      if (!blob) return resolve();
      const file = new File([blob], `lifeos-${stats.key}.png`, { type: "image/png" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: `My ${stats.label} on Life OS` }); } catch {}
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a"); a.href = url; a.download = file.name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      resolve();
    }, "image/png"));
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Share my month"; }
  }
}

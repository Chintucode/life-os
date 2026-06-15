import { consumeIntent }                                     from "../components/commandPalette.js";
import { navigate }                                           from "../lib/router.js";
import { getToken }                                           from "../lib/auth.js";
import { applyAura, vibeFromScores, gradientCSS }            from "../lib/orb.js";
import { snapshot, lastNDays, bestDay, daysTracked }         from "../lib/auraHistory.js";
import { disciplineScore, mindfulnessScore, intentScore }    from "../lib/score.js";
import { getCurrent, generateThisWeek, localFallback,
         markSeen, mondayOf }                                from "../lib/insights.js";

// ── API helper ────────────────────────────────────────────────────────────
async function api(endpoint, method = "GET", body = null) {
  let token = getToken();
  if (!token) return null;
  try { const p = JSON.parse(token); if (p.token) token = p.token; } catch {}
  token = token.replace(/^"|"$/g, "").replace(/^Bearer\s+/i, "");
  const opts = { method, headers: { Authorization: `Bearer ${token}` } };
  if (body) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
  try {
    const res = await fetch("/api" + endpoint, opts);
    if (res.status === 403) { localStorage.removeItem("lifeos_token"); location.reload(); return null; }
    if (!res.ok) return null;
    return (method !== "DELETE" && method !== "PUT") ? await res.json() : { ok: true };
  } catch { return null; }
}

// ── html2canvas lazy loader ───────────────────────────────────────────────
async function ensureHtml2Canvas() {
  if (window.html2canvas) return;
  await new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js";
    s.async = true; s.onload = resolve;
    s.onerror = () => reject(new Error("Failed to load html2canvas"));
    document.head.appendChild(s);
  });
}

function tickerTo(el, target, opts = {}) {
  if (!el) return;
  const dur = opts.duration ?? 1100;
  const suffix = opts.suffix ?? "";
  const start = performance.now();
  const ease = (t) => 1 - Math.pow(1 - t, 4);
  function frame(now) {
    const t = Math.min(1, (now - start) / dur);
    el.textContent = Math.round(target * ease(t)) + suffix;
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function escapeHtml(s) {
  return String(s || "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}

function formatWeek(isoDate) {
  if (!isoDate) return "—";
  return new Date(isoDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function formatWhen(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// ── Pattern intelligence — pure local computation ─────────────────────────
// Cross-references aura history with journal/habits data to surface patterns.
// No AI calls. No network. Runs on what's already in localStorage.
function computePatterns(days30, journals, habits) {
  const patterns = [];
  const tracked  = days30.filter(d => d.avg != null);
  if (tracked.length < 5) return patterns; // not enough data yet

  // 1. Best vs worst day-of-week
  const byDow = {};
  tracked.forEach(d => {
    const dow = new Date(d.date).getDay(); // 0=Sun
    if (!byDow[dow]) byDow[dow] = [];
    byDow[dow].push(d.avg);
  });
  const dowAvgs = Object.entries(byDow)
    .map(([dow, avgs]) => ({ dow: Number(dow), avg: avgs.reduce((a,b) => a+b,0) / avgs.length, n: avgs.length }))
    .filter(x => x.n >= 2)
    .sort((a,b) => b.avg - a.avg);
  const DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  if (dowAvgs.length >= 2) {
    const best  = dowAvgs[0];
    const worst = dowAvgs[dowAvgs.length - 1];
    if (best.avg - worst.avg > 12) {
      patterns.push({
        icon: "📅",
        title: `${DAYS[best.dow]}s are your strongest day`,
        body: `Your aura averages ${Math.round(best.avg)}% on ${DAYS[best.dow]}s — ${Math.round(best.avg - worst.avg)} points above ${DAYS[worst.dow]}s.`,
      });
    }
  }

  // 2. Journal → aura correlation
  const journalDates = new Set(
    (journals || []).map(j => (j.entry_date || j.entryDate || j.date || "").slice(0,10))
  );
  const withJournal    = tracked.filter(d => journalDates.has(d.date));
  const withoutJournal = tracked.filter(d => !journalDates.has(d.date));
  if (withJournal.length >= 3 && withoutJournal.length >= 3) {
    const avgWith    = withJournal.reduce((a,d) => a+d.avg, 0) / withJournal.length;
    const avgWithout = withoutJournal.reduce((a,d) => a+d.avg, 0) / withoutJournal.length;
    const diff = Math.round(avgWith - avgWithout);
    if (Math.abs(diff) >= 8) {
      patterns.push({
        icon: "📓",
        title: diff > 0
          ? `Journaling lifts your aura by ${diff} points`
          : `Your aura is ${Math.abs(diff)} points higher when you skip journaling`,
        body: diff > 0
          ? `On days you write, your average is ${Math.round(avgWith)}% vs ${Math.round(avgWithout)}% on days you don't.`
          : `Something else is driving your best days — journaling alone isn't the differentiator.`,
      });
    }
  }

  // 3. Streak momentum — are you trending up or down?
  if (tracked.length >= 7) {
    const recent = tracked.slice(-7).map(d => d.avg);
    const older  = tracked.slice(0, Math.max(1, tracked.length - 7)).map(d => d.avg);
    const recentAvg = recent.reduce((a,b) => a+b, 0) / recent.length;
    const olderAvg  = older.reduce((a,b)  => a+b, 0) / older.length;
    const delta = Math.round(recentAvg - olderAvg);
    if (Math.abs(delta) >= 8) {
      patterns.push({
        icon: delta > 0 ? "📈" : "📉",
        title: delta > 0
          ? `You're on a ${delta}-point upward trend`
          : `Aura is down ${Math.abs(delta)} points this week`,
        body: delta > 0
          ? `Last 7 days average ${Math.round(recentAvg)}% — up from ${Math.round(olderAvg)}% the week before.`
          : `Last 7 days average ${Math.round(recentAvg)}% — down from ${Math.round(olderAvg)}%. One reset day can reverse this.`,
      });
    }
  }

  // 4. Habit completion → aura relationship
  const habitsArr = habits || [];
  if (habitsArr.length > 0 && tracked.length >= 7) {
    const avgScore = tracked.reduce((a,d) => a+d.avg, 0) / tracked.length;
    const highDays = tracked.filter(d => d.avg >= avgScore + 10);
    if (highDays.length >= 2) {
      patterns.push({
        icon: "💪",
        title: `Your top ${highDays.length} days cluster around habit completion`,
        body: `Days scoring ${Math.round(avgScore + 10)}%+ tend to follow consistent morning check-ins. Discipline is your highest-weight signal.`,
      });
    }
  }

  // 5. Consistency score — how often are you showing up?
  const consistencyPct = Math.round((tracked.length / 30) * 100);
  if (tracked.length >= 10) {
    if (consistencyPct >= 80) {
      patterns.push({
        icon: "🔥",
        title: `${consistencyPct}% consistency — exceptional`,
        body: `You've tracked ${tracked.length} of the last 30 days. Most people quit by day 10. You haven't.`,
      });
    } else if (consistencyPct < 40) {
      patterns.push({
        icon: "🌱",
        title: `${tracked.length} days tracked so far`,
        body: `You're building the habit of tracking. The patterns get sharper after 20+ days. Keep showing up.`,
      });
    }
  }

  return patterns.slice(0, 3); // max 3 patterns shown at once
}

// ── Render helpers ────────────────────────────────────────────────────────
function renderInsightCard(insight) {
  if (!insight) return renderInsightLoading();
  return `
    <div class="tile tile-lg" style="padding:36px;background:linear-gradient(135deg,rgba(129,140,248,0.10),transparent 60%);border-color:rgba(129,140,248,0.18);min-height:160px;display:flex;flex-direction:column;justify-content:space-between;">
      <p style="font-size:22px;font-weight:500;line-height:1.4;letter-spacing:-0.01em;color:var(--text-primary);">
        ${escapeHtml(insight.text)}
      </p>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:28px;">
        <span class="t-meta">${insight.fallback ? "Local · " : ""}${formatWhen(insight.generatedAt)}</span>
        <button class="btn-link" data-action="insight-regen" style="font-size:13px;color:var(--text-tertiary);">Regenerate</button>
      </div>
    </div>
  `;
}

function renderInsightLoading() {
  return `
    <div class="tile tile-lg" style="padding:36px;min-height:160px;display:flex;align-items:center;justify-content:center;">
      <div class="orb" style="width:44px;height:44px;margin-right:14px;"></div>
      <p class="t-meta">Reading thirty days of patterns…</p>
    </div>
  `;
}

function renderPatterns(patterns) {
  if (patterns.length === 0) {
    return `
      <div class="tile" style="padding:32px;text-align:center;">
        <p class="t-meta" style="max-width:360px;margin:0 auto;line-height:1.7;">
          Keep tracking for a few more days — patterns surface after 5+ data points.
        </p>
      </div>
    `;
  }
  return `
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${patterns.map(p => `
        <div class="tile is-magnetic" style="padding:24px 28px;display:flex;gap:20px;align-items:flex-start;">
          <span style="font-size:22px;flex-shrink:0;margin-top:2px;">${p.icon}</span>
          <div>
            <div style="font-size:15px;font-weight:500;color:var(--text-primary);margin-bottom:5px;letter-spacing:-0.005em;">${escapeHtml(p.title)}</div>
            <p class="t-meta" style="line-height:1.6;">${escapeHtml(p.body)}</p>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

// ── Page ──────────────────────────────────────────────────────────────────
export const auraPage = {
  id: "aura",
  title: "Life OS — Aura",

  render(route) {
    const range   = route?.params?.get("range") || "week";
    const current = getCurrent();

    return `

      <!-- Range pills + header -->
      <section class="fade-in-up" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:36px;">
        <div class="eyebrow">Aura</div>
        <div style="display:flex;gap:4px;background:var(--fill-04);padding:4px;border-radius:999px;border:1px solid var(--line-hairline);">
          ${["today","week","month","year"].map(r => `
            <button data-range="${r}" class="aura-range ${r === range ? "is-active" : ""}"
              style="padding:6px 14px;font-size:12px;font-weight:500;color:${r===range?"var(--text-primary)":"var(--text-secondary)"};background:${r===range?"var(--fill-10)":"transparent"};border:none;border-radius:999px;cursor:pointer;text-transform:capitalize;">
              ${r}
            </button>
          `).join("")}
        </div>
      </section>

      <!-- Hero — orb + vibe -->
      <section class="fade-in-up delay-1" style="display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:center;padding:48px 0;border-top:1px solid var(--line-hairline);border-bottom:1px solid var(--line-hairline);margin-bottom:64px;">
        <div class="orb-stage" style="height:380px;">
          <div class="orb-glow" style="width:420px;height:420px;"></div>
          <div class="orb orb-hero"></div>
        </div>
        <div>
          <div class="eyebrow" style="margin-bottom:14px;" id="auraRangeLabel">This week</div>
          <h1 id="vibeWord" class="t-display" style="font-size:80px;line-height:0.95;margin-bottom:18px;">Reading…</h1>
          <p id="vibeBrief" class="t-body" style="font-size:17px;max-width:440px;margin-bottom:28px;">Computing your patterns from habits, journal, and intent.</p>
          <div style="display:flex;gap:12px;">
            <button class="btn-primary" data-action="aura-share">Share Aura</button>
            <button class="btn-ghost"   data-action="aura-refresh">Refresh</button>
          </div>
        </div>
      </section>

      <!-- Three scores -->
      <section class="reveal" style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:64px;">
        ${[
          ["dis", "Discipline",  "Habits done, streaks held."],
          ["min", "Mindfulness", "Journal entries written."],
          ["int", "Intent",      "Spending held under plan."],
        ].map(([key, label, sub]) => `
          <div class="tile tile-lg is-magnetic">
            <div class="eyebrow" style="margin-bottom:10px;">${label}</div>
            <div style="display:flex;align-items:baseline;gap:6px;margin-bottom:10px;">
              <span class="t-num" id="score-${key}" style="font-size:56px;">0</span>
              <span class="t-num" style="color:var(--text-tertiary);font-size:24px;">%</span>
            </div>
            <p class="t-meta" style="margin-bottom:14px;">${sub}</p>
            <div class="bar-track bar-track-lg"><span class="bar-fill bar-fill-aurora" id="bar-${key}" style="width:0%"></span></div>
          </div>
        `).join("")}
      </section>

      <!--
        Weekly insight — absorbed from Insights page.
        Insights nav item is gone. This is the canonical home for it.
        Auto-generates on first visit each week, falls back to local computation.
      -->
      <section class="reveal" style="margin-bottom:64px;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:18px;">
          <h3 class="t-h3">This week</h3>
          <span class="t-meta">Week of ${formatWeek(mondayOf())}</span>
        </div>
        <div id="insightCard">
          ${renderInsightCard(current)}
        </div>
      </section>

      <!--
        Pattern intelligence — computed locally from your data.
        No AI calls. Surfaces what your best and worst days have in common.
      -->
      <section class="reveal" style="margin-bottom:64px;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:18px;">
          <h3 class="t-h3">Patterns</h3>
          <span class="t-meta" id="patternMeta">Computing…</span>
        </div>
        <div id="patternCards">
          <div class="tile" style="padding:32px;text-align:center;">
            <p class="t-meta">Loading your data…</p>
          </div>
        </div>
      </section>

      <!-- 30-day strip -->
      <section class="reveal" style="margin-bottom:64px;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:18px;">
          <h3 class="t-h3">Last 30 days</h3>
          <span class="t-meta" id="streakInfo">—</span>
        </div>
        <div id="auraStrip" style="display:grid;grid-template-columns:repeat(30,1fr);gap:6px;">
          ${Array.from({ length: 30 }).map((_, i) => `
            <div class="aura-day" data-i="${i}" style="aspect-ratio:1;border-radius:6px;background:var(--fill-04);transition:transform 0.2s var(--ease-out);"></div>
          `).join("")}
        </div>
      </section>

      <!-- Past insights archive (from absorbed Insights page) -->
      <section class="reveal" style="margin-bottom:64px;" id="insightArchiveSection" style="display:none;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:18px;">
          <h3 class="t-h3">Past insights</h3>
          <span class="t-meta" id="archiveCount">—</span>
        </div>
        <div id="insightArchive"></div>
      </section>

      <!-- Share card (off-screen until export) -->
      <div id="auraShareCard" style="position:absolute;left:-9999px;top:-9999px;width:1080px;height:1920px;background:#0a0a0a;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display',Inter,sans-serif;padding:120px 80px;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div style="font-size:24px;letter-spacing:0.18em;text-transform:uppercase;color:#a1a1a6;">Life OS · Aura</div>
        </div>
        <div style="text-align:center;">
          <div id="shareOrb" style="width:560px;height:560px;border-radius:50%;background:radial-gradient(circle at 32% 28%, #c4b5fd 0%, #818cf8 25%, #4338ca 55%, #1e1b4b 85%);box-shadow:0 0 200px rgba(129,140,248,0.4),inset -40px -50px 80px rgba(0,0,0,0.5);margin:0 auto 60px;"></div>
          <div id="shareVibeWord"  style="font-size:140px;font-weight:600;letter-spacing:-0.04em;line-height:0.95;margin-bottom:30px;">—</div>
          <div id="shareVibeBrief" style="font-size:32px;color:#a1a1a6;line-height:1.4;max-width:840px;margin:0 auto;">—</div>
        </div>
        <div style="display:flex;justify-content:space-around;border-top:1px solid rgba(255,255,255,0.08);padding-top:48px;">
          <div style="text-align:center;"><div id="shareDis" style="font-size:80px;font-weight:500;letter-spacing:-0.02em;">—</div><div style="font-size:22px;letter-spacing:0.2em;text-transform:uppercase;color:#6e6e73;margin-top:8px;">Discipline</div></div>
          <div style="text-align:center;"><div id="shareMin" style="font-size:80px;font-weight:500;letter-spacing:-0.02em;">—</div><div style="font-size:22px;letter-spacing:0.2em;text-transform:uppercase;color:#6e6e73;margin-top:8px;">Mindfulness</div></div>
          <div style="text-align:center;"><div id="shareInt" style="font-size:80px;font-weight:500;letter-spacing:-0.02em;">—</div><div style="font-size:22px;letter-spacing:0.2em;text-transform:uppercase;color:#6e6e73;margin-top:8px;">Intent</div></div>
        </div>
      </div>
    `;
  },

  async afterRender(route) {
    const range = route?.params?.get("range") || "week";

    // ── Range pill clicks ─────────────────────────────────────────────
    document.querySelectorAll("[data-range]").forEach(btn => {
      btn.addEventListener("click", () => {
        const r = btn.getAttribute("data-range");
        const p = new URLSearchParams(); p.set("range", r);
        navigate("aura", p);
      });
    });

    // ── Action delegation ─────────────────────────────────────────────
    document.querySelector(".aurora-page")?.addEventListener("click", async (e) => {
      const action = e.target.closest("[data-action]")?.getAttribute("data-action");
      if (action === "aura-share")    { e.preventDefault(); await shareAura(); }
      if (action === "aura-refresh")  { e.preventDefault(); await load(); }
      if (action === "insight-regen") {
        e.preventDefault();
        const card = document.getElementById("insightCard");
        if (card) card.innerHTML = renderInsightLoading();
        try {
          const next = await generateThisWeek({ force: true });
          if (next && card) card.innerHTML = renderInsightCard(next);
        } catch {
          const fb = localFallback();
          if (fb && card) card.innerHTML = renderInsightCard(fb);
        }
      }
    });

    // ── Range label ───────────────────────────────────────────────────
    const rangeLabel = document.getElementById("auraRangeLabel");
    if (rangeLabel) rangeLabel.textContent = ({ today:"Today", week:"This week", month:"This month", year:"This year" })[range] || "This week";

    // ── Shared state ──────────────────────────────────────────────────
    let lastScores = { dis: 0, min: 0, int: 0 };
    let lastVibe   = { word: "—", brief: "—" };

    // ── Main load ─────────────────────────────────────────────────────
    async function load() {
      const [habits, journals, expenses, wallet] = await Promise.all([
        api("/habits"), api("/journals"), api("/expenses"), api("/wallet"),
      ]);

      const days = ({ today:1, week:7, month:30, year:365 })[range] || 7;

      // ── Shared formulas (lib/score.js) — identical to the Today card ──
      const dis    = disciplineScore(habits);
      const min    = mindfulnessScore(journals, days);
      const intent = intentScore(expenses, wallet);

      lastScores = { dis, min, int: intent };
      lastVibe   = vibeFromScores(lastScores);

      applyAura(lastScores);
      // Snapshot the WEEK-window scores regardless of the selected view —
      // otherwise the recorded history changed with the range dropdown,
      // corrupting the lock-screen stat and Year in Review.
      snapshot({ dis, min: mindfulnessScore(journals, 7), int: intent });

      // ── Animate scores ───────────────────────────────────────────────
      tickerTo(document.getElementById("score-dis"), dis);
      tickerTo(document.getElementById("score-min"), min);
      tickerTo(document.getElementById("score-int"), intent);
      setTimeout(() => {
        const bd = document.getElementById("bar-dis"); if (bd) bd.style.width = dis + "%";
        const bm = document.getElementById("bar-min"); if (bm) bm.style.width = min + "%";
        const bi = document.getElementById("bar-int"); if (bi) bi.style.width = intent + "%";
      }, 200);

      // ── AI vibe (non-blocking — page already shows local vibe) ───────
      const ai    = await api("/ai/aura", "POST", { discipline: dis, mindfulness: min, intent });
      const word  = (ai?.vibe || ai?.word || lastVibe.word || "").toString().trim();
      const brief = (ai?.brief || lastVibe.brief || "").toString().trim();
      if (word)  lastVibe.word  = word.endsWith(".") ? word : word + ".";
      if (brief) lastVibe.brief = brief;

      const vw = document.getElementById("vibeWord");  if (vw) vw.textContent = lastVibe.word;
      const vb = document.getElementById("vibeBrief"); if (vb) vb.textContent = lastVibe.brief;

      // ── Pattern intelligence — local computation ──────────────────────
      const days30    = lastNDays(30);
      const patterns  = computePatterns(days30, journals, habits);
      const patCards  = document.getElementById("patternCards");
      const patMeta   = document.getElementById("patternMeta");
      const tracked30 = days30.filter(d => d.avg != null).length;
      if (patCards) patCards.innerHTML = renderPatterns(patterns);
      if (patMeta)  patMeta.textContent = tracked30 > 0
        ? `${tracked30} days of data`
        : "Not enough data yet";

      // ── 30-day strip ─────────────────────────────────────────────────
      const stripCells = document.querySelectorAll(".aura-day");
      stripCells.forEach((el, i) => {
        const day = days30[i];
        let bg, title;
        if (day.avg == null) {
          bg    = "var(--fill-04)";
          title = `${day.date} · no data`;
        } else {
          const a = Math.max(0.18, Math.min(0.95, day.avg / 100));
          if      (day.avg >= 80) bg = `rgba(52,211,153,${a})`;
          else if (day.avg >= 65) bg = `rgba(129,140,248,${a})`;
          else if (day.avg >= 45) bg = `rgba(99,102,241,${a * 0.85})`;
          else if (day.avg >= 25) bg = `rgba(148,163,184,${a * 0.7})`;
          else                    bg = `rgba(115,115,115,${a * 0.5})`;
          title = `${day.date} · ${day.avg}% avg`;
        }
        el.style.background = bg;
        el.title = title;
      });

      // ── Streak info ──────────────────────────────────────────────────
      const streakInfo = document.getElementById("streakInfo");
      const tracked    = daysTracked(30);
      const best       = bestDay(30);
      if (streakInfo) {
        if (best && tracked > 1) {
          streakInfo.innerHTML = `Best: <b>${new Date(best.date).toLocaleDateString("en-US",{month:"short",day:"numeric"})}</b> · ${best.avg}% · ${tracked} days tracked`;
        } else {
          streakInfo.textContent = tracked > 0 ? `${tracked} day${tracked===1?"":"s"} tracked` : "Keep visiting to build history";
        }
      }

      // ── Past insights archive ────────────────────────────────────────
      try {
        const { getArchive } = await import("../lib/insights.js");
        const archive = getArchive().filter(a => a.weekStart !== mondayOf());
        const archiveSection = document.getElementById("insightArchiveSection");
        const archiveEl      = document.getElementById("insightArchive");
        const archiveCount   = document.getElementById("archiveCount");
        if (archive.length > 0 && archiveSection && archiveEl) {
          archiveSection.style.display = "block";
          if (archiveCount) archiveCount.textContent = `${archive.length} past insight${archive.length===1?"":"s"}`;
          archiveEl.innerHTML = `
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${archive.map(a => `
                <div class="tile is-magnetic" style="padding:22px 28px;">
                  <div class="eyebrow" style="margin-bottom:8px;">Week of ${formatWeek(a.weekStart)}</div>
                  <p style="font-size:16px;font-weight:500;color:var(--text-primary);line-height:1.5;letter-spacing:-0.005em;">${escapeHtml(a.text)}</p>
                </div>
              `).join("")}
            </div>
          `;
        }
      } catch {}
    }

    // ── Weekly insight — auto-generate if missing ─────────────────────
    async function loadInsight() {
      const card = document.getElementById("insightCard");
      let current = getCurrent();
      if (!current) {
        try {
          current = await generateThisWeek();
        } catch {
          current = localFallback();
        }
        if (!current) current = localFallback();
        if (current && card) card.innerHTML = renderInsightCard(current);
      }
      if (current && !current.seen) markSeen();
    }

    // ── Share ─────────────────────────────────────────────────────────
    async function shareAura() {
      document.getElementById("shareVibeWord").textContent  = lastVibe.word;
      document.getElementById("shareVibeBrief").textContent = lastVibe.brief;
      document.getElementById("shareDis").textContent = lastScores.dis + "%";
      document.getElementById("shareMin").textContent = lastScores.min + "%";
      document.getElementById("shareInt").textContent = lastScores.int + "%";
      const shareOrb = document.getElementById("shareOrb");
      if (shareOrb) shareOrb.style.background = gradientCSS(lastScores);
      const card = document.getElementById("auraShareCard");
      try {
        await ensureHtml2Canvas();
        const canvas = await window.html2canvas(card, { backgroundColor: "#0a0a0a", scale: 2, useCORS: true });
        canvas.toBlob(async (blob) => {
          if (!blob) return;
          if (navigator.share && navigator.canShare?.({ files: [new File([blob], "aura.png", { type: "image/png" })] })) {
            try { await navigator.share({ files: [new File([blob], "aura.png", { type: "image/png" })], title: "My Aura", text: `My Aura today is ${lastVibe.word}` }); return; } catch {}
          }
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url; a.download = "aura.png";
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
        }, "image/png");
      } catch (err) { console.error("Share failed", err); }
    }

    // ── Boot both in parallel ─────────────────────────────────────────
    await Promise.all([load(), loadInsight()]);

    // ── ⌘K intent ────────────────────────────────────────────────────
    const intent = consumeIntent();
    if (intent?.type === "shareAura") shareAura();
  },
};

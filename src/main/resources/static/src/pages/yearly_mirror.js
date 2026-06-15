import { navigate }       from "../lib/router.js";
import { getToken }        from "../lib/auth.js";
import { getAll as getAura } from "../lib/auraHistory.js";
import { getAll as getRefl } from "../lib/reflections.js";
import { lastNDays as linesNDays, getDefinitions } from "../lib/lines.js";

async function api(endpoint) {
  let token = getToken();
  if (!token) return null;
  try { const p = JSON.parse(token); if (p.token) token = p.token; } catch {}
  token = token.replace(/^"|"$/g, "").replace(/^Bearer\s+/i, "");
  try {
    const res = await fetch("/api" + endpoint, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

function escapeHtml(s) { return String(s || "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"); }
function fmtINR(n) { return "₹" + Math.round(Number(n || 0)).toLocaleString("en-IN"); }

export const yearlyMirrorPage = {
  id: "yearly_mirror",
  title: "Life OS — Year in Review",

  render() {
    return `
      <main style="min-height:100vh;background:var(--bg-canvas);padding:60px 20px 100px;">
        <!-- Close X -->
        <button data-action="ym-close"
          style="position:fixed;top:24px;right:24px;width:40px;height:40px;border-radius:50%;background:var(--fill-06);border:1px solid var(--line-hairline);color:var(--text-secondary);font-size:18px;cursor:pointer;z-index:10;display:flex;align-items:center;justify-content:center;">
          ✕
        </button>

        <div id="ymContent" style="max-width:760px;margin:0 auto;">
          <!-- Title slide -->
          <section style="min-height:80vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;animation:fade-in-up 0.9s var(--ease-out) both;">
            <div class="orb orb-hero" style="margin-bottom:48px;"></div>
            <div class="eyebrow" style="margin-bottom:20px;">Life OS</div>
            <h1 style="font-size:clamp(64px,9vw,108px);font-weight:600;letter-spacing:-0.035em;line-height:0.95;margin-bottom:20px;">Your year.</h1>
            <p class="t-body" style="font-size:18px;max-width:480px;" id="ymSubtitle">Computing your patterns…</p>
          </section>

          <!-- Slides will inject here -->
          <div id="ymSlides"></div>

          <!-- Outro -->
          <section id="ymOutro" style="display:none;min-height:60vh;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:80px 20px;border-top:1px solid var(--line-hairline);margin-top:60px;">
            <div class="orb" style="width:120px;height:120px;margin-bottom:32px;"></div>
            <h2 class="t-display" style="margin-bottom:14px;">Onward.</h2>
            <p class="t-body" style="max-width:460px;margin-bottom:36px;">Another year of building yourself. The system is ready when you are.</p>
            <div style="display:flex;gap:12px;justify-content:center;">
              <button class="btn-primary" data-action="ym-share" id="ymShareBtn">Share my year</button>
              <button class="btn-ghost" data-action="ym-close">Back to Today</button>
            </div>
          </section>
        </div>

        <!-- Off-screen share card -->
        <div id="ymShareCard" style="position:absolute;left:-9999px;top:-9999px;width:1080px;height:1920px;background:#0a0a0a;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display',Inter,sans-serif;padding:120px 80px;display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div style="font-size:24px;letter-spacing:0.18em;text-transform:uppercase;color:#a1a1a6;">Life OS · Year in Review</div>
          </div>
          <div style="text-align:center;">
            <div id="ymShareOrb" style="width:480px;height:480px;border-radius:50%;background:radial-gradient(circle at 32% 28%,#c4b5fd,#818cf8 25%,#4338ca 55%,#1e1b4b 85%);box-shadow:0 0 200px rgba(129,140,248,0.4),inset -40px -50px 80px rgba(0,0,0,0.5);margin:0 auto 50px;"></div>
            <div id="ymShareTitle" style="font-size:120px;font-weight:600;letter-spacing:-0.035em;line-height:1;margin-bottom:30px;">My year.</div>
            <div id="ymShareStats" style="font-size:28px;color:#a1a1a6;line-height:1.5;max-width:840px;margin:0 auto;"></div>
          </div>
          <div style="text-align:center;font-size:20px;color:#6e6e73;letter-spacing:0.05em;">— Life OS</div>
        </div>
      </main>
    `;
  },

  async afterRender() {
    document.querySelector(".aurora-page")?.parentElement?.scrollTo?.({ top: 0 });

    // Close handler
    document.addEventListener("click", function ymClose(e) {
      const action = e.target.closest("[data-action]")?.getAttribute("data-action");
      if (action === "ym-close") { e.preventDefault(); document.removeEventListener("click", ymClose); navigate("dashboard"); }
      if (action === "ym-share") { e.preventDefault(); shareYear(); }
    });

    // Compute the year
    const stats = await computeYear();
    const subtitle = document.getElementById("ymSubtitle");
    if (subtitle) {
      subtitle.innerHTML = `<b>${stats.daysActive}</b> days. <b>${stats.touchpoints}</b> moments captured.`;
    }

    // Render slides
    const slidesEl = document.getElementById("ymSlides");
    if (slidesEl) slidesEl.innerHTML = renderSlides(stats);

    // Set up scroll-reveal for slides
    document.querySelectorAll(".ym-slide").forEach(el => el.classList.add("reveal"));
    setTimeout(() => {
      const obs = new IntersectionObserver((entries) => {
        entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("is-visible"); obs.unobserve(e.target); } });
      }, { threshold: 0.15 });
      document.querySelectorAll(".ym-slide.reveal").forEach(el => obs.observe(el));
    }, 60);

    // Show outro after a delay
    setTimeout(() => {
      const outro = document.getElementById("ymOutro");
      if (outro) outro.style.display = "flex";
    }, 600);

    // Share handler
    async function shareYear() {
      const btn = document.getElementById("ymShareBtn");
      if (btn) { btn.disabled = true; btn.textContent = "Preparing…"; }

      // Bake values into share card
      document.getElementById("ymShareTitle").textContent = stats.heroTitle || "My year.";
      document.getElementById("ymShareStats").innerHTML =
        `${stats.daysActive} active days<br>` +
        `${stats.totalJournal} journal entries<br>` +
        (stats.totalSpent > 0 ? `${fmtINR(stats.totalSpent)} tracked<br>` : "") +
        (stats.bestDay ? `Best aura: ${stats.bestDay.avg}% on ${formatDate(stats.bestDay.date)}` : "");

      try {
        if (!window.html2canvas) {
          await new Promise((res, rej) => {
            const s = document.createElement("script");
            s.src = "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js";
            s.onload = res; s.onerror = rej;
            document.head.appendChild(s);
          });
        }
        const canvas = await window.html2canvas(document.getElementById("ymShareCard"), { backgroundColor: "#0a0a0a", scale: 2 });
        canvas.toBlob(async (blob) => {
          if (!blob) return;
          if (navigator.share && navigator.canShare?.({ files: [new File([blob], "year.png", { type: "image/png" })] })) {
            try { await navigator.share({ files: [new File([blob], "year.png", { type: "image/png" })], title: "My Life OS Year" }); }
            catch {}
          } else {
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url; a.download = "lifeos-year.png";
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
          }
        }, "image/png");
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = "Share my year"; }
      }
    }
  },
};

async function computeYear() {
  const [habits, expenses, journals] = await Promise.all([
    api("/habits"), api("/expenses"), api("/journals"),
  ]);

  const aura = getAura();
  const refl = getRefl();
  const linesData = linesNDays(365);

  const oneYearAgo = Date.now() - 365 * 86400000;

  // Aura
  const auraEntries = Object.entries(aura).map(([d, v]) => ({ date: d, ...v }));
  const auraInWindow = auraEntries.filter(a => new Date(a.date).getTime() >= oneYearAgo);
  const bestDay = auraInWindow.length
    ? auraInWindow.reduce((b, x) => (x.avg > b.avg ? x : b), auraInWindow[0])
    : null;
  const auraAvg = auraInWindow.length
    ? Math.round(auraInWindow.reduce((s, x) => s + (x.avg || 0), 0) / auraInWindow.length)
    : 0;

  // Reflections
  const reflEntries = Object.entries(refl).filter(([d]) => new Date(d).getTime() >= oneYearAgo);
  const yesCount = reflEntries.filter(([_, v]) => v.evening === 1).length;
  const noCount  = reflEntries.filter(([_, v]) => v.evening === 0).length;

  // Journals
  const journalsInWindow = (journals || []).filter(j => {
    const t = new Date(j.entry_date || j.entryDate || j.date || 0).getTime();
    return t >= oneYearAgo;
  });
  // Mood distribution
  const moodDist = [0, 0, 0, 0, 0];
  journalsInWindow.forEach(j => { const m = Number(j.mood || 3); if (m >= 1 && m <= 5) moodDist[m - 1]++; });
  const dominantMood = moodDist.indexOf(Math.max(...moodDist)) + 1;
  const moodLabels = ["Heavy", "Low", "Steady", "Good", "Radiant"];

  // Expenses
  const expensesInWindow = (expenses || []).filter(e => new Date(e.date).getTime() >= oneYearAgo);
  const totalSpent = expensesInWindow.reduce((s, e) => s + Number(e.amount || 0), 0);
  const byCategory = {};
  expensesInWindow.forEach(e => {
    const c = e.category || "random";
    byCategory[c] = (byCategory[c] || 0) + Number(e.amount || 0);
  });
  const topCategory = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];

  // Habits
  const longestStreak = (habits || []).reduce((m, h) => Math.max(m, Number(h.currentStreak || 0)), 0);
  const longestStreakName = (habits || []).find(h => Number(h.currentStreak || 0) === longestStreak)?.name;

  // Lines
  const lineDefs = getDefinitions(true); // include archived
  let totalKept = 0, totalBroke = 0;
  linesData.forEach(d => {
    Object.values(d.log).forEach(v => { if (v === "kept") totalKept++; else if (v === "broke") totalBroke++; });
  });

  // Days active = days with ANY entry
  const activeDays = new Set();
  auraInWindow.forEach(a => activeDays.add(a.date));
  reflEntries.forEach(([d]) => activeDays.add(d));
  journalsInWindow.forEach(j => activeDays.add(String(j.entry_date || j.entryDate || j.date).slice(0, 10)));
  expensesInWindow.forEach(e => activeDays.add(String(e.date).slice(0, 10)));
  linesData.forEach(d => { if (Object.keys(d.log).length) activeDays.add(d.date); });

  const touchpoints =
    auraInWindow.length + reflEntries.length + journalsInWindow.length +
    expensesInWindow.length + totalKept + totalBroke;

  // Hero title from dominant pattern
  let heroTitle = "My year.";
  if (yesCount > noCount * 2 && reflEntries.length >= 30) heroTitle = "A year of yes.";
  else if (longestStreak >= 30) heroTitle = `${longestStreak} days, unbroken.`;
  else if (auraAvg >= 65) heroTitle = "A focused year.";
  else if (totalKept > totalBroke * 3 && totalKept >= 30) heroTitle = "A year, held.";

  return {
    daysActive: activeDays.size,
    touchpoints,
    heroTitle,
    bestDay,
    auraAvg,
    dominantMood,
    dominantMoodLabel: moodLabels[dominantMood - 1] || "Steady",
    yesCount,
    noCount,
    totalJournal: journalsInWindow.length,
    totalSpent,
    topCategory: topCategory ? topCategory[0] : null,
    topCategoryAmount: topCategory ? topCategory[1] : 0,
    longestStreak,
    longestStreakName,
    totalKept,
    totalBroke,
    lineDefs: lineDefs.length,
  };
}

function renderSlides(s) {
  const slides = [];

  // Hero title slide
  if (s.heroTitle && s.heroTitle !== "My year.") {
    slides.push(`
      <section class="ym-slide" style="min-height:60vh;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:80px 20px;">
        <div class="eyebrow" style="margin-bottom:18px;">Your year, in three words</div>
        <h2 style="font-size:clamp(56px,8vw,96px);font-weight:600;letter-spacing:-0.03em;line-height:1;color:var(--text-primary);">${escapeHtml(s.heroTitle)}</h2>
      </section>
    `);
  }

  // Days active
  slides.push(`
    <section class="ym-slide" style="min-height:50vh;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:60px 20px;">
      <div class="eyebrow" style="margin-bottom:18px;">You showed up</div>
      <div style="font-size:clamp(96px,14vw,180px);font-weight:600;letter-spacing:-0.04em;line-height:0.9;color:var(--text-primary);">${s.daysActive}</div>
      <p class="t-body" style="margin-top:18px;font-size:20px;">days you opened this app and made a mark.</p>
    </section>
  `);

  // Best day
  if (s.bestDay) {
    slides.push(`
      <section class="ym-slide" style="min-height:50vh;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:60px 20px;">
        <div class="eyebrow" style="margin-bottom:18px;">Your highest day</div>
        <h2 style="font-size:clamp(56px,7vw,80px);font-weight:600;letter-spacing:-0.025em;line-height:1.05;margin-bottom:16px;">${formatDate(s.bestDay.date)}</h2>
        <p class="t-body" style="font-size:20px;">aura at <b>${s.bestDay.avg}%</b> — your best.</p>
      </section>
    `);
  }

  // Reflections
  if (s.yesCount + s.noCount >= 10) {
    const yesRate = Math.round((s.yesCount / (s.yesCount + s.noCount)) * 100);
    slides.push(`
      <section class="ym-slide" style="min-height:50vh;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:60px 20px;">
        <div class="eyebrow" style="margin-bottom:18px;">Days that became what you wanted</div>
        <div style="font-size:clamp(96px,14vw,180px);font-weight:600;letter-spacing:-0.04em;line-height:0.9;">${yesRate}<span style="color:var(--text-tertiary);">%</span></div>
        <p class="t-body" style="margin-top:18px;font-size:20px;">${s.yesCount} yes · ${s.noCount} no</p>
      </section>
    `);
  }

  // Streak
  if (s.longestStreak >= 7) {
    slides.push(`
      <section class="ym-slide" style="min-height:50vh;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:60px 20px;">
        <div class="eyebrow" style="margin-bottom:18px;">Your longest streak</div>
        <div style="font-size:clamp(96px,14vw,180px);font-weight:600;letter-spacing:-0.04em;line-height:0.9;">${s.longestStreak} <span style="font-size:0.4em;color:var(--text-tertiary);font-weight:500;">days</span></div>
        ${s.longestStreakName ? `<p class="t-body" style="margin-top:18px;font-size:20px;">"${escapeHtml(s.longestStreakName)}"</p>` : ""}
      </section>
    `);
  }

  // Spending
  if (s.totalSpent > 0) {
    slides.push(`
      <section class="ym-slide" style="min-height:50vh;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:60px 20px;">
        <div class="eyebrow" style="margin-bottom:18px;">You tracked</div>
        <div style="font-size:clamp(72px,11vw,140px);font-weight:600;letter-spacing:-0.035em;line-height:0.95;">${fmtINR(s.totalSpent)}</div>
        ${s.topCategory ? `<p class="t-body" style="margin-top:18px;font-size:20px;">most went to <b>${escapeHtml(capitalize(s.topCategory))}</b> — ${fmtINR(s.topCategoryAmount)}</p>` : ""}
      </section>
    `);
  }

  // Lines
  if (s.totalKept >= 10) {
    const keptRate = Math.round((s.totalKept / (s.totalKept + s.totalBroke)) * 100);
    slides.push(`
      <section class="ym-slide" style="min-height:50vh;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:60px 20px;">
        <div class="eyebrow" style="margin-bottom:18px;">Lines you held</div>
        <div style="font-size:clamp(96px,14vw,180px);font-weight:600;letter-spacing:-0.04em;line-height:0.9;">${keptRate}<span style="color:var(--text-tertiary);">%</span></div>
        <p class="t-body" style="margin-top:18px;font-size:20px;">${s.totalKept} times kept · ${s.totalBroke} crossed</p>
      </section>
    `);
  }

  // Journal mood
  if (s.totalJournal >= 10) {
    slides.push(`
      <section class="ym-slide" style="min-height:50vh;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:60px 20px;">
        <div class="eyebrow" style="margin-bottom:18px;">Your year, in a word</div>
        <h2 style="font-size:clamp(72px,10vw,120px);font-weight:600;letter-spacing:-0.03em;line-height:1;">${s.dominantMoodLabel}.</h2>
        <p class="t-body" style="margin-top:18px;font-size:20px;">across ${s.totalJournal} journal entries</p>
      </section>
    `);
  }

  return slides.join("");
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric" });
}
function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

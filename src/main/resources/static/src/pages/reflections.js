import {
  getToday, setMorning, setEvening, setNote,
  getSettings, setSettings, lastNDays, stats,
  ensureNotificationPermission, startScheduler, getAll
} from "../lib/reflections.js";

function escapeHtml(s) { return String(s || "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"); }

export const reflectionsPage = {
  id: "reflections",
  title: "Life OS — Reflections",

  render() {
    const today = getToday() || {};
    const settings = getSettings();
    const s = stats(30);

    const mState = today.morning ? "answered" : "pending";
    const eState = today.evening != null ? "answered" : (today.morning ? "pending" : "locked");

    return `
      <!-- Hero -->
      <section class="fade-in-up" style="margin-bottom:48px;">
        <div class="eyebrow" style="margin-bottom:14px;">Reflections</div>
        <h1 class="t-display">Two questions,<br><span style="color:var(--text-tertiary);">every day.</span></h1>
        <p id="reflHeroPara" class="t-body" style="margin-top:14px;max-width:560px;">
          ${s.daysAnswered > 0
            ? `<b>${s.daysAnswered}</b> reflections logged · <b>${s.yesRate}%</b> of days became what you wanted them to be`
            : "A morning intention. An evening verdict. Nothing else."}
        </p>
      </section>

      <!-- Today's two cards -->
      <section id="reflCardsSection" class="reveal" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:56px;">
        ${buildCardsHTML(today, settings, mState, eState)}
      </section>

      <!-- 30-day calendar -->
      <section class="reveal" style="margin-bottom:56px;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:20px;">
          <h3 class="t-h3">Last 30 days</h3>
          <span class="t-meta">${s.yesCount} yes · ${s.noCount} no</span>
        </div>
        <div id="reflGrid" style="display:grid;grid-template-columns:repeat(15,1fr);gap:6px;">
          ${lastNDays(30).map(d => {
            let bg, title;
            if (d.evening === 1)        { bg = "rgba(52,211,153,0.55)"; title = `${d.date} · yes — "${d.morning || ""}"`; }
            else if (d.evening === 0)   { bg = "rgba(251,113,133,0.45)"; title = `${d.date} · no — "${d.morning || ""}"`; }
            else if (d.morning)         { bg = "rgba(129,140,248,0.30)"; title = `${d.date} · intention set, no verdict`; }
            else                         { bg = "var(--fill-04)"; title = `${d.date} · no entry`; }
            return `<div title="${escapeHtml(title)}" style="aspect-ratio:1;border-radius:5px;background:${bg};transition:transform 0.2s var(--ease-out);" onmouseenter="this.style.transform='scale(1.18)'" onmouseleave="this.style.transform=''"></div>`;
          }).join("")}
        </div>
        <div style="display:flex;gap:18px;margin-top:14px;font-size:11px;color:var(--text-tertiary);">
          <span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:rgba(52,211,153,0.55);vertical-align:middle;margin-right:6px;"></span>Yes</span>
          <span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:rgba(251,113,133,0.45);vertical-align:middle;margin-right:6px;"></span>No</span>
          <span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:rgba(129,140,248,0.30);vertical-align:middle;margin-right:6px;"></span>Intention only</span>
        </div>
      </section>

      <!-- Past entries -->
      <section class="reveal" style="margin-bottom:56px;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:20px;">
          <h3 class="t-h3">Recent reflections</h3>
        </div>
        <div id="reflList" class="tile" style="padding:0;overflow:hidden;">
          ${renderRecent()}
        </div>
      </section>

      <!-- Settings -->
      <section class="reveal">
        <div class="tile tile-lg">
          <div class="eyebrow" style="margin-bottom:18px;">Schedule</div>
          <form id="reflSettingsForm" style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
            <div>
              <label class="field-label">Morning prompt time</label>
              <input name="morning" type="time" class="field" value="${pad(settings.morningHour)}:${pad(settings.morningMinute)}" />
            </div>
            <div>
              <label class="field-label">Evening prompt time</label>
              <input name="evening" type="time" class="field" value="${pad(settings.eveningHour)}:${pad(settings.eveningMinute)}" />
            </div>
            <div style="grid-column:1/-1;display:flex;gap:12px;align-items:center;border-top:1px solid var(--line-hairline);padding-top:16px;">
              <input type="checkbox" id="notifToggle" name="notif" ${settings.notificationsEnabled ? "checked" : ""} style="width:18px;height:18px;cursor:pointer;" />
              <label for="notifToggle" style="font-size:14px;color:var(--text-primary);cursor:pointer;flex:1;">
                Send browser notifications at these times
                <div class="t-meta" style="margin-top:2px;">Works while the tab is open or installed as PWA. Otherwise prompts surface as in-page banners on Today.</div>
              </label>
            </div>
            <div style="grid-column:1/-1;">
              <button type="submit" class="btn-primary">Save schedule</button>
            </div>
          </form>
        </div>
      </section>
    `;
  },

  afterRender() {
    const root = document.querySelector(".aurora-page");

    // ── Click delegation ────────────────────────────────────────────
    root?.addEventListener("click", async (e) => {
      const action = e.target.closest("[data-action]")?.getAttribute("data-action");
      if (!action) return;

      if (action === "ref-morning-save") {
        e.preventDefault();
        const t = document.getElementById("morningInput")?.value.trim();
        if (!t) return;
        setMorning(t);
        partialUpdate();
        return;
      }
      if (action === "ref-morning-edit") {
        e.preventDefault();
        // Re-open the input by clearing the morning field temporarily
        const all = JSON.parse(localStorage.getItem("lifeos_reflections") || "{}");
        const today = new Date().toISOString().slice(0, 10);
        if (all[today]) { delete all[today].morning; localStorage.setItem("lifeos_reflections", JSON.stringify(all)); }
        partialUpdate();
        return;
      }
      if (action === "ref-evening-yes") {
        e.preventDefault();
        const note = document.getElementById("eveningNote")?.value || "";
        setEvening(true, note);
        partialUpdate();
        return;
      }
      if (action === "ref-evening-no") {
        e.preventDefault();
        const note = document.getElementById("eveningNote")?.value || "";
        setEvening(false, note);
        partialUpdate();
        return;
      }
      if (action === "ref-evening-edit") {
        e.preventDefault();
        const all = JSON.parse(localStorage.getItem("lifeos_reflections") || "{}");
        const today = new Date().toISOString().slice(0, 10);
        if (all[today]) { delete all[today].evening; delete all[today].evening_at; localStorage.setItem("lifeos_reflections", JSON.stringify(all)); }
        partialUpdate();
        return;
      }
    });

    // ── Settings form ────────────────────────────────────────────────
    document.getElementById("reflSettingsForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const [mh, mm] = String(fd.get("morning")).split(":").map(Number);
      const [eh, em] = String(fd.get("evening")).split(":").map(Number);
      const notif = e.target.querySelector("#notifToggle").checked;

      if (notif) {
        const perm = await ensureNotificationPermission();
        if (perm !== "granted") {
          alert(perm === "denied"
            ? "Notifications are blocked in your browser settings. You can re-enable in site permissions."
            : "Notifications aren't supported on this browser.");
          e.target.querySelector("#notifToggle").checked = false;
          return;
        }
      }

      setSettings({
        morningHour: mh, morningMinute: mm,
        eveningHour: eh, eveningMinute: em,
        notificationsEnabled: notif,
      });
      startScheduler();
      // Quick acknowledgement
      const btn = e.target.querySelector('button[type="submit"]');
      if (btn) { const o = btn.textContent; btn.textContent = "Saved ✓"; setTimeout(() => btn.textContent = o, 1200); }
    });

    // Auto-focus morning input if pending
    setTimeout(() => document.getElementById("morningInput")?.focus(), 100);

    function partialUpdate() {
      const today    = getToday() || {};
      const settings = getSettings();
      const s        = stats(30);
      const mState   = today.morning ? "answered" : "pending";
      const eState   = today.evening != null ? "answered" : (today.morning ? "pending" : "locked");

      // Hero paragraph
      const heroPara = document.getElementById("reflHeroPara");
      if (heroPara) heroPara.innerHTML = s.daysAnswered > 0
        ? `<b>${s.daysAnswered}</b> reflections logged · <b>${s.yesRate}%</b> of days became what you wanted them to be`
        : "A morning intention. An evening verdict. Nothing else.";

      // Two-card section
      const cardsSection = document.getElementById("reflCardsSection");
      if (cardsSection) cardsSection.innerHTML = buildCardsHTML(today, settings, mState, eState);

      // 30-day grid
      const grid = document.getElementById("reflGrid");
      if (grid) grid.innerHTML = lastNDays(30).map(d => {
        let bg, title;
        if (d.evening === 1)      { bg = "rgba(52,211,153,0.55)";  title = `${d.date} · yes — "${d.morning || ""}"`; }
        else if (d.evening === 0) { bg = "rgba(251,113,133,0.45)"; title = `${d.date} · no — "${d.morning || ""}"`; }
        else if (d.morning)       { bg = "rgba(129,140,248,0.30)"; title = `${d.date} · intention set, no verdict`; }
        else                      { bg = "var(--fill-04)"; title = `${d.date} · no entry`; }
        return `<div title="${escapeHtml(title)}" style="aspect-ratio:1;border-radius:5px;background:${bg};transition:transform 0.2s var(--ease-out);" onmouseenter="this.style.transform='scale(1.18)'" onmouseleave="this.style.transform=''"></div>`;
      }).join("");

      // Recent list
      const list = document.getElementById("reflList");
      if (list) list.innerHTML = renderRecent();

      // Make any newly-injected .reveal sections visible
      document.querySelectorAll(".reveal:not(.is-visible)").forEach(el => el.classList.add("is-visible"));

      // Re-focus morning input if it just became visible
      setTimeout(() => document.getElementById("morningInput")?.focus(), 60);
    }
  },
};

// ── Shared card template — used by both render() and partialUpdate() ──────────
function buildCardsHTML(today, settings, mState, eState) {
  return `
    <div class="tile tile-lg" style="padding:32px;min-height:280px;display:flex;flex-direction:column;justify-content:space-between;${mState==="answered"?"background:linear-gradient(135deg,rgba(129,140,248,0.10),transparent 60%);":""}">
      <div>
        <div class="eyebrow" style="margin-bottom:14px;">Morning · ${formatTime(settings.morningHour, settings.morningMinute)}</div>
        ${mState === "answered" ? `
          <h2 class="t-h2" style="margin-bottom:10px;">Today's intention</h2>
          <p style="font-size:22px;font-weight:500;line-height:1.4;color:var(--text-primary);letter-spacing:-0.01em;">"${escapeHtml(today.morning)}"</p>
        ` : `
          <h2 class="t-h2" style="margin-bottom:14px;">What's one thing you want today to be?</h2>
          <p class="t-meta" style="margin-bottom:18px;">One sentence. No rules.</p>
          <textarea id="morningInput" class="field" placeholder="Patient. Productive. Quiet. Bold." rows="3" style="font-size:18px;line-height:1.4;letter-spacing:-0.005em;"></textarea>
        `}
      </div>
      <div style="display:flex;gap:8px;align-items:center;margin-top:18px;">
        ${mState === "answered" ? `
          <button class="btn-link" data-action="ref-morning-edit" style="font-size:13px;">Edit</button>
        ` : `
          <button class="btn-primary" data-action="ref-morning-save">Set intention</button>
        `}
      </div>
    </div>

    <div class="tile tile-lg" style="padding:32px;min-height:280px;display:flex;flex-direction:column;justify-content:space-between;${eState==="answered" && today.evening===1 ? "background:linear-gradient(135deg,rgba(52,211,153,0.10),transparent 60%);" : eState==="answered" && today.evening===0 ? "background:linear-gradient(135deg,rgba(251,113,133,0.08),transparent 60%);" : ""}">
      <div>
        <div class="eyebrow" style="margin-bottom:14px;">Evening · ${formatTime(settings.eveningHour, settings.eveningMinute)}</div>
        ${eState === "locked" ? `
          <h2 class="t-h2" style="margin-bottom:10px;color:var(--text-tertiary);">Set your morning intention first.</h2>
          <p class="t-meta">The evening question depends on it.</p>
        ` : eState === "answered" ? `
          <h2 class="t-h2" style="margin-bottom:10px;">Today ${today.evening === 1 ? "became what you wanted." : "didn't become what you wanted."}</h2>
          ${today.note ? `<p class="t-body" style="margin-top:12px;font-style:italic;color:var(--text-secondary);">"${escapeHtml(today.note)}"</p>` : ""}
        ` : `
          <h2 class="t-h2" style="margin-bottom:8px;">Did today become that?</h2>
          <p class="t-body" style="font-style:italic;color:var(--text-secondary);margin-bottom:24px;">"${escapeHtml(today.morning)}"</p>
          <textarea id="eveningNote" class="field" placeholder="A line about today (optional)" rows="2" style="font-size:14px;margin-bottom:14px;"></textarea>
        `}
      </div>
      <div style="display:flex;gap:8px;align-items:center;margin-top:18px;">
        ${eState === "pending" ? `
          <button class="btn-primary" data-action="ref-evening-yes">Yes</button>
          <button class="btn-ghost" data-action="ref-evening-no">No</button>
        ` : eState === "answered" ? `
          <button class="btn-link" data-action="ref-evening-edit" style="font-size:13px;">Change verdict</button>
        ` : ""}
      </div>
    </div>
  `;
}

// Helpers
function pad(n) { return String(n).padStart(2, "0"); }
function formatTime(h, m) {
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${pad(m)} ${ampm}`;
}
function renderRecent() {
  const days = lastNDays(14).filter(d => d.morning).reverse(); // newest first
  if (!days.length) return `<div style="padding:32px;text-align:center;color:var(--text-tertiary);">No reflections yet. Start with the morning question.</div>`;
  return days.map(d => {
    const dStr = new Date(d.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    const verdictBadge =
      d.evening === 1 ? `<span style="padding:3px 8px;border-radius:6px;background:rgba(52,211,153,0.18);color:#34d399;font-size:11px;font-weight:500;">Yes</span>` :
      d.evening === 0 ? `<span style="padding:3px 8px;border-radius:6px;background:rgba(251,113,133,0.18);color:#fb7185;font-size:11px;font-weight:500;">No</span>` :
                        `<span style="padding:3px 8px;border-radius:6px;background:var(--fill-04);color:var(--text-tertiary);font-size:11px;">—</span>`;
    return `
      <div style="padding:18px 22px;border-bottom:1px solid var(--line-hairline);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:6px;">
          <span class="t-meta">${dStr}</span>
          ${verdictBadge}
        </div>
        <p style="font-size:15px;color:var(--text-primary);line-height:1.45;">"${escapeHtml(d.morning)}"</p>
        ${d.note ? `<p class="t-meta" style="margin-top:6px;font-style:italic;">${escapeHtml(d.note)}</p>` : ""}
      </div>
    `;
  }).join("");
}

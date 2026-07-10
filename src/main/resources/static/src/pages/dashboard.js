import { navigate } from "../lib/router.js";
import { getToken } from "../lib/auth.js";
import { applyAura } from "../lib/orb.js";
import { getToday as getTodayReflection, pendingPrompt, setMorning, setEvening, getSettings as getReflSettings, startScheduler } from "../lib/reflections.js";
import { getCurrent as getCurrentInsight, localFallback as localInsightFallback } from "../lib/insights.js";
import { todayCompletion, disciplineScore, mindfulnessScore, intentScore, dailyBudgetOf } from "../lib/score.js";
import { maybeCelebrate } from "../lib/celebrate.js";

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

// ── Helpers ───────────────────────────────────────────────────────────────
function fmtINR(n) { return "₹" + Number(n || 0).toLocaleString("en-IN"); }
function greetingByHour(h) {
  if (h < 5)  return "Late night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 21) return "Good evening";
  return "Good night";
}
function userName() {
  return localStorage.getItem("lifeos_user_name") || localStorage.getItem("lifeos_username") || "there";
}
function escapeHtml(s) {
  return String(s || "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}
function formatTime(h, m) {
  const ampm = h < 12 ? "AM" : "PM";
  const h12  = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${String(m).padStart(2,"0")} ${ampm}`;
}
function fmtDate() {
  return new Date().toLocaleDateString("en-US", { weekday:"long", day:"numeric", month:"long" });
}
function todayKey() { return new Date().toISOString().slice(0,10); }
function tickerTo(el, target, opts = {}) {
  if (!el) return;
  const dur  = opts.duration ?? 900;
  const fmt  = opts.fmt || ((v) => Math.round(v).toLocaleString("en-IN"));
  const start = performance.now();
  const ease  = (t) => 1 - Math.pow(1-t, 4);
  function frame(now) {
    const t = Math.min(1, (now - start) / dur);
    el.textContent = fmt(target * ease(t));
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ─────────────────────────────────────────────────────────────────────────────
// QUICK-LOG BAR
// Floating pill above mobile nav. 4 actions: Expense · Habit · Mood · Intention.
// Expands inline. No navigation. No page reload for most actions.
// Mounts after data loads so habits are available for the habit list.
// Unmounts cleanly on hashchange (when user navigates away from Today).
// ─────────────────────────────────────────────────────────────────────────────

const QL_CSS = `
<style id="ql-styles">
  .ql-wrap {
    position: fixed;
    /* 56px tab bar + 8px gap, plus the iPhone home-indicator inset */
    bottom: calc(64px + env(safe-area-inset-bottom, 0px));
    left: 50%;
    transform: translateX(-50%);
    z-index: 900;
    width: min(500px, calc(100vw - 24px));
    pointer-events: none;
  }
  .ql-panel {
    background: var(--bg-glass-strong);
    backdrop-filter: blur(32px) saturate(1.8);
    -webkit-backdrop-filter: blur(32px) saturate(1.8);
    border: 1px solid var(--line-soft);
    border-radius: 20px;
    padding: 20px 20px 16px;
    margin-bottom: 8px;
    pointer-events: all;
    display: none;
    opacity: 0;
    transform: translateY(10px);
    transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.16,1,0.3,1);
  }
  .ql-panel.open {
    display: block;
    opacity: 1;
    transform: translateY(0);
  }
  .ql-panel-label {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-tertiary);
    margin-bottom: 14px;
  }
  .ql-bar {
    background: var(--bg-glass-strong);
    backdrop-filter: blur(32px) saturate(1.8);
    -webkit-backdrop-filter: blur(32px) saturate(1.8);
    border: 1px solid var(--line-soft);
    border-radius: 999px;
    padding: 5px 6px;
    display: flex;
    align-items: center;
    gap: 2px;
    pointer-events: all;
    box-shadow: 0 8px 40px rgba(0,0,0,0.5), 0 2px 8px rgba(0,0,0,0.3);
  }
  .ql-btn {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 9px 10px;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--text-tertiary);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.14s, color 0.14s;
    white-space: nowrap;
    font-family: inherit;
  }
  .ql-btn:hover  { background: var(--fill-06); color: var(--text-primary); }
  .ql-btn.active { background: var(--aurora-glow-soft); color: var(--aurora-2); }
  .ql-sep { width: 1px; height: 16px; background: var(--fill-06); flex-shrink: 0; }
  /* Panel inputs */
  .ql-input {
    width: 100%;
    background: var(--fill-05);
    border: 1px solid var(--fill-08);
    border-radius: 12px;
    padding: 11px 14px;
    color: var(--text-primary);
    font-size: 15px;
    font-family: inherit;
    outline: none;
    box-sizing: border-box;
    transition: border-color 0.15s;
    margin-bottom: 8px;
  }
  .ql-input:focus { border-color: rgba(129,140,248,0.35); }
  .ql-input-row { display: flex; gap: 8px; margin-bottom: 8px; }
  .ql-input-row .ql-input { margin-bottom: 0; flex: 1; }
  .ql-action {
    width: 100%;
    padding: 11px;
    margin-top: 4px;
    border: none;
    border-radius: 12px;
    background: var(--aurora-2);
    color: #fff;
    font-size: 14px;
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
    transition: opacity 0.15s, transform 0.1s;
  }
  .ql-action:hover   { opacity: 0.88; }
  .ql-action:active  { transform: scale(0.98); }
  .ql-action:disabled { opacity: 0.38; cursor: default; }
  /* Habit list */
  .ql-habits { display: flex; flex-direction: column; gap: 6px; max-height: 190px; overflow-y: auto; }
  .ql-habit {
    display: flex; align-items: center; gap: 10px;
    padding: 10px 13px; border-radius: 12px;
    border: 1px solid var(--fill-07);
    background: var(--fill-03);
    cursor: pointer; font-size: 13px;
    color: var(--text-primary);
    transition: background 0.12s;
  }
  .ql-habit:hover { background: var(--fill-07); }
  .ql-habit.done  { border-color: rgba(52,211,153,0.25); background: rgba(52,211,153,0.06); color: #34d399; }
  .ql-check {
    width: 17px; height: 17px; border-radius: 50%;
    border: 1.5px solid var(--fill-18);
    display: flex; align-items: center; justify-content: center;
    font-size: 9px; flex-shrink: 0; transition: all 0.14s;
  }
  .ql-habit.done .ql-check { background: #34d399; border-color: #34d399; color: #061a0e; font-weight: 800; }
  /* Mood */
  .ql-moods { display: flex; gap: 6px; justify-content: space-between; margin-bottom: 8px; }
  .ql-mood {
    flex: 1; padding: 10px 4px; text-align: center;
    border: 1px solid var(--fill-07);
    border-radius: 12px; background: var(--fill-03);
    cursor: pointer; font-size: 19px; line-height: 1;
    transition: all 0.12s;
  }
  .ql-mood:hover  { background: var(--fill-07); }
  .ql-mood.picked { border-color: rgba(129,140,248,0.35); background: rgba(129,140,248,0.10); }
  .ql-mood-lbl { display: block; font-size: 9px; color: var(--text-tertiary); margin-top: 4px; }
  /* Toast */
  .ql-toast {
    position: fixed; bottom: calc(132px + env(safe-area-inset-bottom, 0px)); left: 50%; transform: translateX(-50%);
    background: var(--bg-glass-strong); border: 1px solid var(--fill-09);
    backdrop-filter: blur(24px); border-radius: 999px;
    padding: 8px 18px; font-size: 13px; color: var(--text-primary);
    z-index: 1100; white-space: nowrap; pointer-events: none;
    animation: ql-up 0.2s ease;
  }
  @keyframes ql-up {
    from { opacity:0; transform:translate(-50%,6px); }
    to   { opacity:1; transform:translate(-50%,0); }
  }
</style>`;

function qlToast(msg) {
  document.querySelector(".ql-toast")?.remove();
  const t = document.createElement("div");
  t.className = "ql-toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t?.remove(), 2000);
}

function mountQuickLog(habits) {
  // Clean up any stale instance
  document.getElementById("ql-root")?.remove();
  document.getElementById("ql-styles")?.remove();
  document.head.insertAdjacentHTML("beforeend", QL_CSS);

  const root = document.createElement("div");
  root.id = "ql-root";
  root.className = "ql-wrap";
  root.innerHTML = `
    <div class="ql-panel" id="qlPanel">
      <div class="ql-panel-label" id="qlLabel"></div>
      <div id="qlBody"></div>
    </div>
    <div class="ql-bar">
      <button class="ql-btn" data-ql="expense">₹&nbsp; Expense</button>
      <div class="ql-sep"></div>
      <button class="ql-btn" data-ql="habit">✓&nbsp; Habit</button>
      <div class="ql-sep"></div>
      <button class="ql-btn" data-ql="mood">◎&nbsp; Mood</button>
      <div class="ql-sep"></div>
      <button class="ql-btn" data-ql="intention">→&nbsp; Intention</button>
    </div>
  `;
  document.body.appendChild(root);

  const panel = document.getElementById("qlPanel");
  const label = document.getElementById("qlLabel");
  const body  = document.getElementById("qlBody");
  let current = null;

  function open(action) {
    current = action;
    root.querySelectorAll(".ql-btn").forEach(b => b.classList.toggle("active", b.dataset.ql === action));
    const map = { expense: buildExpense, habit: buildHabit, mood: buildMood, intention: buildIntention };
    const { title, html } = map[action]?.() || {};
    if (label) label.textContent = title || "";
    if (body)  body.innerHTML    = html  || "";
    panel.style.display = "block";
    requestAnimationFrame(() => panel.classList.add("open"));
    wire(action);
  }

  function close() {
    current = null;
    root.querySelectorAll(".ql-btn").forEach(b => b.classList.remove("active"));
    panel.classList.remove("open");
    setTimeout(() => { panel.style.display = "none"; if (body) body.innerHTML = ""; }, 230);
  }

  // Bar clicks
  root.querySelectorAll(".ql-btn").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      btn.dataset.ql === current ? close() : open(btn.dataset.ql);
    });
  });
  // Document-level listeners are removed on route change — previously they
  // piled up on every visit to Today, referencing detached roots.
  const onDocClick = e => { if (current && !root.contains(e.target)) close(); };
  const onDocKey   = e => { if (e.key === "Escape" && current) close(); };
  document.addEventListener("click",  onDocClick);
  document.addEventListener("keydown", onDocKey);
  window.addEventListener("hashchange", () => {
    document.removeEventListener("click",  onDocClick);
    document.removeEventListener("keydown", onDocKey);
  }, { once: true });

  // ── Content builders ────────────────────────────────────────────────────

  function buildExpense() {
    return {
      title: "Log expense",
      html: `
        <input  class="ql-input" id="qlET" placeholder="Coffee, auto, Swiggy…" autocomplete="off">
        <div class="ql-input-row">
          <input class="ql-input" id="qlEA" type="number" placeholder="₹ Amount" min="0" inputmode="decimal">
          <select class="ql-input" id="qlEC" style="cursor:pointer;">
            <!-- values must match the Wallet's category ids exactly -->
            <option value="food">Food</option>
            <option value="transport">Transport</option>
            <option value="housing">Housing</option>
            <option value="clothes">Clothing</option>
            <option value="electronics">Electronics</option>
            <option value="health">Health</option>
            <option value="savings">Savings</option>
            <option value="random" selected>Other</option>
          </select>
        </div>
        <button class="ql-action" id="qlES">Add expense</button>
      `,
    };
  }

  function buildHabit() {
    const arr = habits || [];
    if (!arr.length) return {
      title: "Check habit",
      html: `<p style="font-size:13px;color:var(--text-secondary);text-align:center;padding:14px 0;">No habits yet — add one in Pulse.</p>`,
    };
    const day = new Date().getDay(); // weeklyHistory is Sun=0…Sat=6
    return {
      title: "Check habit",
      html: `<div class="ql-habits">${arr.map(h => {
        const done = (h.weeklyHistory || "")[day] === "1";
        return `<div class="ql-habit ${done?"done":""}" data-hid="${h.id}">
          <div class="ql-check">${done?"✓":""}</div>
          <span>${escapeHtml(h.emoji||"🎯")} ${escapeHtml(h.name)}</span>
          ${done?`<span style="margin-left:auto;font-size:11px;opacity:.5">done</span>`:""}
        </div>`;
      }).join("")}</div>`,
    };
  }

  function buildMood() {
    const moods = [{e:"😔",l:"Heavy",v:1},{e:"😞",l:"Low",v:2},{e:"😐",l:"Steady",v:3},{e:"🙂",l:"Good",v:4},{e:"😊",l:"Radiant",v:5}];
    return {
      title: "How are you right now?",
      html: `<div class="ql-moods">${moods.map(m=>`
        <button class="ql-mood" data-mv="${m.v}" title="${m.l}">${m.e}<span class="ql-mood-lbl">${m.l}</span></button>
      `).join("")}</div>
      <p style="font-size:11px;color:var(--text-tertiary);text-align:center;">Saved to today's journal mood.</p>`,
    };
  }

  function buildIntention() {
    const existing = getTodayReflection()?.morning || "";
    return {
      title: "Today's intention",
      html: `
        <input class="ql-input" id="qlII" placeholder="Patient. Focused. Present. Bold."
          value="${escapeHtml(existing)}" autocomplete="off">
        <button class="ql-action" id="qlIS">${existing ? "Update" : "Set intention"}</button>
      `,
    };
  }

  // ── Wire panel interactions ─────────────────────────────────────────────

  function wire(action) {
    if (action === "expense") {
      const titleInput = document.getElementById("qlET");
      const catSelect  = document.getElementById("qlEC");
      // Keyword → Wallet category id (same buckets the Money page uses)
      const KMAP = {
        food:        ["swiggy","zomato","food","lunch","dinner","breakfast","coffee","tea","chai","restaurant","biryani","pizza"],
        transport:   ["uber","ola","auto","rapido","petrol","fuel","bus","train","metro","cab"],
        clothes:     ["myntra","ajio","clothes","shoes","shirt","jeans","kurta","dress"],
        electronics: ["amazon","flipkart","phone","laptop","charger","earphones","gadget"],
        health:      ["pharmacy","medicine","gym","doctor","hospital","protein","apollo"],
        housing:     ["rent","electricity","wifi","internet","maintenance","gas","water"],
        savings:     ["sip","mutual fund","gold","fd","investment","zerodha","groww"],
      };
      titleInput?.addEventListener("input", () => {
        const v = titleInput.value.toLowerCase();
        for (const [cat, words] of Object.entries(KMAP)) {
          if (words.some(w => v.includes(w))) { catSelect.value = cat; break; }
        }
      });
      setTimeout(() => titleInput?.focus(), 50);

      const submit = async () => {
        const title  = document.getElementById("qlET")?.value.trim();
        const amount = parseFloat(document.getElementById("qlEA")?.value || "0");
        const cat    = document.getElementById("qlEC")?.value || "random";
        if (!title || !amount || amount <= 0) { qlToast("Enter title and amount"); return; }
        const btn = document.getElementById("qlES");
        if (btn) { btn.disabled = true; btn.textContent = "Saving…"; }
        const res = await api("/expenses", "POST", { title, amount, category: cat, date: todayKey() });
        if (res) {
          // Optimistically update wallet tile
          const wn = document.getElementById("walletToday");
          if (wn) { const cur = parseFloat(wn.textContent.replace(/,/g,""))||0; tickerTo(wn, cur+amount, {fmt:v=>Math.round(v).toLocaleString("en-IN")}); }
          const ws = document.getElementById("walletSub");
          if (ws) ws.textContent = `Latest: ${title}`;
          qlToast(`₹${amount.toLocaleString("en-IN")} logged ✓`);
          close();
        } else {
          if (btn) { btn.disabled = false; btn.textContent = "Add expense"; }
          qlToast("Failed. Try again.");
        }
      };
      document.getElementById("qlES")?.addEventListener("click", submit);
      document.getElementById("qlET")?.addEventListener("keydown", e => { if (e.key==="Enter") submit(); });
    }

    if (action === "habit") {
      body.querySelectorAll(".ql-habit").forEach(chip => {
        chip.addEventListener("click", async () => {
          const id     = chip.dataset.hid;
          const wasDone = chip.classList.contains("done");
          // Optimistic
          chip.classList.toggle("done", !wasDone);
          const chk = chip.querySelector(".ql-check");
          if (chk) chk.textContent = !wasDone ? "✓" : "";
          // Update local habits array
          const h = (habits||[]).find(x => String(x.id)===String(id));
          if (h) { const day=new Date().getDay(); const hist=(h.weeklyHistory||"0000000").split(""); hist[day]=!wasDone?"1":"0"; h.weeklyHistory=hist.join(""); }
          // API
          const dayIndex = new Date().getDay();
          const res = await api(`/habits/${id}/toggleDay?dayIndex=${dayIndex}&isDone=${!wasDone}`, "PUT");
          if (res) {
            // Refresh habits pulse tile
            const { done, total, pct: donePct } = todayCompletion(habits);
            const pv=document.querySelector('[data-pulse="habits"]'); if(pv) pv.textContent=`${done}/${total}`;
            const pb=document.querySelector('[data-pulse-bar="habits"]'); if(pb) pb.style.width=donePct+"%";
            qlToast(!wasDone ? "Done ✓" : "Unmarked");
            // Perfect day — every habit ticked. Celebrate once per day.
            if (!wasDone && total > 0 && done === total) {
              maybeCelebrate(`perfect_${todayKey()}`, {
                eyebrow: "Perfect day",
                big: `${done}/${total}`,
                line: "Every habit, done. Days like this compound.",
              });
            }
          } else {
            chip.classList.toggle("done", wasDone);
            if (chk) chk.textContent = wasDone ? "✓" : "";
            qlToast("Failed. Try again.");
          }
        });
      });
    }

    if (action === "mood") {
      const LABELS = {1:"Heavy",2:"Low",3:"Steady",4:"Good",5:"Radiant"};
      body.querySelectorAll(".ql-mood").forEach(btn => {
        btn.addEventListener("click", async () => {
          const mood = parseInt(btn.dataset.mv);
          body.querySelectorAll(".ql-mood").forEach(b => b.classList.remove("picked"));
          btn.classList.add("picked");
          // Update today's existing mood entry instead of stacking duplicates.
          const journals = await api("/journals") || [];
          const existing = journals.find(j =>
            String(j.entry_date || j.entryDate || j.date || "").slice(0, 10) === todayKey() &&
            String(j.title || "").startsWith("Mood ·"));
          const payload = { title: `Mood · ${LABELS[mood]}`, body: "", mood, entry_date: todayKey() };
          const res = existing
            ? await api(`/journals/${existing.id}`, "PUT", payload)
            : await api("/journals", "POST", payload);
          if (res) { qlToast(`${LABELS[mood]} ${existing ? "updated" : "logged"} ✓`); setTimeout(() => close(), 650); }
          else qlToast("Failed. Try again.");
        });
      });
    }

    if (action === "intention") {
      setTimeout(() => document.getElementById("qlII")?.focus(), 50);
      const submit = () => {
        const val = document.getElementById("qlII")?.value.trim();
        if (!val) { qlToast("Type something first"); return; }
        setMorning(val);
        // Update intention strip in-place — no reload
        const strip = document.getElementById("intentionStrip");
        if (strip) {
          strip.style.display = "block";
          strip.innerHTML = `
            <div class="tile is-magnetic" style="padding:22px 28px;display:flex;align-items:center;gap:18px;">
              <div class="eyebrow" style="flex-shrink:0;">Today's intention</div>
              <p style="flex:1;font-size:17px;font-weight:500;color:var(--text-primary);letter-spacing:-0.005em;font-style:italic;">"${escapeHtml(val)}"</p>
              <span style="padding:3px 10px;border-radius:999px;background:var(--fill-06);color:var(--text-tertiary);font-size:11px;font-weight:500;letter-spacing:0.04em;">PENDING</span>
            </div>`;
        }
        // Hide morning prompt if it was showing
        const prompt = document.getElementById("reflPromptBanner");
        if (prompt) prompt.style.display = "none";
        qlToast("Intention set ✓");
        close();
      };
      document.getElementById("qlIS")?.addEventListener("click", submit);
      document.getElementById("qlII")?.addEventListener("keydown", e => { if (e.key==="Enter") submit(); });
    }
  }
}

// ── Page ──────────────────────────────────────────────────────────────────
export const dashboardPage = {
  id: "dashboard",
  title: "Life OS — Today",

  render() {
    const name  = userName();
    const hour  = new Date().getHours();
    const greet = greetingByHour(hour);

    return `
      <!-- Hero -->
      <section class="fade-in-up" style="margin-bottom:64px;">
        <div class="eyebrow" style="margin-bottom:14px;">${fmtDate()} · <span id="dashClock">--:--</span></div>
        <h1 class="t-display">
          ${greet}, ${name}.<br>
          <span style="color:var(--text-tertiary);font-weight:400;">Today is yours.</span>
        </h1>
        <!-- Skeleton loading: replaced by real summary after API load -->
        <div id="dashSummaryWrap" style="max-width:520px;margin-top:18px;">
          <span id="dashSummary" class="t-body" style="display:none;"></span>
          <span id="dashSummarySkeleton" class="skeleton skeleton-text" style="width:72%;"></span>
        </div>
      </section>

      <!-- First-run banner (hidden until shown) -->
      <section id="welcomeBanner" class="fade-in-up delay-1" style="display:none;margin-bottom:48px;">
        <div class="tile tile-lg is-magnetic"
             style="display:flex;align-items:center;justify-content:space-between;gap:24px;
                    padding:28px;cursor:pointer;
                    border-color:rgba(129,140,248,0.2);"
             data-action="welcome-onboard">
          <div style="display:flex;align-items:center;gap:24px;">
            <div class="orb"
                 style="width:56px;height:56px;flex-shrink:0;
                        box-shadow:0 0 36px var(--orb-glow),inset -8px -10px 18px rgba(0,0,0,0.4);">
            </div>
            <div>
              <div class="t-h3" style="margin-bottom:4px;">Hi, ${escapeHtml(name)}.</div>
              <p class="t-meta">Your first habit is 30 seconds away.</p>
            </div>
          </div>
          <span class="btn-primary" style="flex-shrink:0;">Set up in 30s</span>
        </div>
      </section>

      <!-- Reflection ritual -->
      <section id="reflPromptBanner" class="fade-in-up delay-1" style="display:none;margin-bottom:48px;"></section>
      <section id="intentionStrip"   class="fade-in-up delay-1" style="display:none;margin-bottom:48px;"></section>

      <!-- Weekly insight -->
      <section id="insightStrip" class="fade-in-up delay-2" style="display:none;margin-bottom:48px;"></section>

      <!-- Aura preview -->
      <section class="reveal" style="margin-bottom:56px;">
        <div id="dashAuraGrid"
             style="display:grid;grid-template-columns:1fr 1fr;gap:36px;align-items:center;
                    padding:40px 0;
                    border-top:1px solid var(--line-hairline);
                    border-bottom:1px solid var(--line-hairline);">
          <!-- Orb — secondary to the score, not hero-sized here -->
          <div class="orb-stage" style="height:200px;cursor:pointer;" data-action="dash-go-aura" role="button" aria-label="Open Aura">
            <div class="orb-glow"></div>
            <div class="orb"></div>
          </div>
          <div>
            <div class="eyebrow" style="margin-bottom:14px;">Today's aura</div>
            <!-- Score is the hero, orb is the accent -->
            <h2 id="auraVibe" class="t-h1" style="margin-bottom:10px;">
              <span class="skeleton skeleton-title" style="width:120px;"></span>
            </h2>
            <p id="auraBrief" class="t-body" style="margin-bottom:24px;">
              <span class="skeleton skeleton-text" style="width:90%;"></span>
            </p>
            <div style="display:flex;gap:24px;">
              <div>
                <div class="t-num" style="font-size:24px;" id="auraDis">
                  <span class="skeleton" style="width:40px;height:28px;display:inline-block;"></span>
                </div>
                <div class="eyebrow" style="font-size:10px;margin-top:4px;">Discipline</div>
              </div>
              <div>
                <div class="t-num" style="font-size:24px;" id="auraMin">
                  <span class="skeleton" style="width:40px;height:28px;display:inline-block;"></span>
                </div>
                <div class="eyebrow" style="font-size:10px;margin-top:4px;">Mindfulness</div>
              </div>
              <div>
                <div class="t-num" style="font-size:24px;" id="auraInt">
                  <span class="skeleton" style="width:40px;height:28px;display:inline-block;"></span>
                </div>
                <div class="eyebrow" style="font-size:10px;margin-top:4px;">Intent</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Pulse pillars -->
      <section class="reveal" style="margin-bottom:56px;">
        <div class="section-header" data-action="dash-go-habits" role="button" tabindex="0" aria-label="Open Habits">
          <h3 class="t-h3">Habits</h3>
          <span class="material-symbols-outlined disclosure-chevron">chevron_right</span>
        </div>
        <div id="pulseGrid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;">
          ${["Workout","Calories","Sleep","Habits"].map(n=>`
            <div class="tile is-magnetic" style="height:130px;display:flex;flex-direction:column;justify-content:space-between;">
              <div class="t-meta">${n}</div>
              <div class="t-num" style="font-size:26px;" data-pulse="${n.toLowerCase()}">
                <span class="skeleton" style="width:48px;height:26px;display:inline-block;"></span>
              </div>
              <div class="bar-track"><span class="bar-fill bar-fill-aurora" data-pulse-bar="${n.toLowerCase()}" style="width:0%"></span></div>
            </div>
          `).join("")}
        </div>
      </section>

      <!-- Wallet + Lines -->
      <section id="dashWalletGrid" class="reveal" style="display:grid;grid-template-columns:1.4fr 1fr;gap:12px;margin-bottom:56px;">
        <div class="tile tile-lg is-magnetic" style="cursor:pointer;" data-action="dash-go-treasury">
          <div class="eyebrow" style="margin-bottom:10px;">Wallet · today</div>
          <div style="display:flex;align-items:baseline;gap:6px;margin-bottom:8px;">
            <span class="t-num" style="color:var(--text-tertiary);font-size:32px;">₹</span>
            <span id="walletToday" class="t-num-xl">
              <span class="skeleton skeleton-num"></span>
            </span>
          </div>
          <p id="walletSub" class="t-meta" style="margin-bottom:18px;">
            <span class="skeleton skeleton-text" style="width:60%;"></span>
          </p>
          <div class="bar-track bar-track-lg"><span class="bar-fill bar-fill-aurora" id="walletBar" style="width:0%"></span></div>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-tertiary);margin-top:8px;">
            <span id="walletBudgetText"></span>
            <span id="walletPct"></span>
          </div>
        </div>
        <div class="tile tile-lg is-magnetic" id="linesTile"
             style="display:flex;flex-direction:column;justify-content:space-between;cursor:pointer;"
             data-action="dash-go-lines">
          <div>
            <div class="eyebrow" style="margin-bottom:10px;">Lines · today</div>
            <p id="linesText" class="t-body" style="color:var(--text-primary);margin-bottom:14px;">
              <span class="skeleton skeleton-text" style="width:80%;"></span>
            </p>
          </div>
          <div>
            <div id="linesStreak" class="t-num" style="font-size:26px;margin-bottom:14px;display:none;"></div>
            <span class="btn-link" id="linesCta" style="display:flex;align-items:center;gap:4px;">
              Lines
              <span class="material-symbols-outlined disclosure-chevron">chevron_right</span>
            </span>
          </div>
        </div>
      </section>

      <!-- Memory — section header is itself the navigation trigger -->
      <section class="reveal" style="margin-bottom:56px;">
        <div class="section-header" data-action="dash-go-journal" role="button" tabindex="0" aria-label="Open Memory">
          <h3 class="t-h3">Memory</h3>
          <span class="material-symbols-outlined disclosure-chevron">chevron_right</span>
        </div>
        <div id="memoryTile" class="tile tile-lg is-magnetic" style="cursor:pointer;" data-action="dash-go-journal">
          <div class="eyebrow" style="margin-bottom:14px;">Latest entry</div>
          <div id="memoryTitle" class="t-h2" style="margin-bottom:12px;">
            <span class="skeleton skeleton-title" style="width:60%;"></span>
          </div>
          <p id="memoryBody" class="t-body"
             style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;">
            <span class="skeleton skeleton-text" style="width:100%;"></span>
            <span class="skeleton skeleton-text" style="width:85%;margin-top:6px;"></span>
            <span class="skeleton skeleton-text" style="width:55%;margin-top:6px;"></span>
          </p>
        </div>
      </section>

      <!-- 90-Day Reset -->
      ${(() => {
        const start = localStorage.getItem("lifeos_reset_start");
        let day = 0;
        if (start) day = Math.min(Math.floor((Date.now() - new Date(start).getTime()) / 86400000) + 1, 90);
        const started = day > 0;
        const pct = Math.round((day / 90) * 100);
        return `
        <section class="reveal" style="margin-bottom:120px;">
          <div class="section-header" data-action="dash-go-reset" role="button" tabindex="0" aria-label="Open 90-Day Reset">
            <h3 class="t-h3">90-Day Reset</h3>
            <span class="material-symbols-outlined disclosure-chevron">chevron_right</span>
          </div>
          <div class="tile tile-lg is-magnetic" style="cursor:pointer;" data-action="dash-go-reset">
            <div class="eyebrow" style="margin-bottom:14px;">${started ? "In progress" : "The rebuild"}</div>
            <div class="t-h2" style="margin-bottom:12px;">${started ? `Day ${day} of 90.` : "Start your 90-day reset."}</div>
            <p class="t-body" style="color:var(--text-secondary);${started ? "margin-bottom:16px;" : ""}">${started ? "Keep going — phases, weekly habits, and milestones." : "Rebuild your habits over 90 days, in three phases."}</p>
            ${started ? `<div class="bar-track bar-track-lg"><span class="bar-fill bar-fill-aurora" style="width:${pct}%"></span></div>` : ""}
          </div>
        </section>`;
      })()}

    `;
  },

  async afterRender() {
    // ── Live clock ───────────────────────────────────────────────────────
    const clockEl = document.getElementById("dashClock");
    const tick = () => {
      const d = new Date();
      if (clockEl) clockEl.textContent = `${d.getHours().toString().padStart(2,"0")}:${d.getMinutes().toString().padStart(2,"0")}`;
    };
    tick();
    const clockInt = setInterval(tick, 30000);
    window.addEventListener("hashchange", () => {
      clearInterval(clockInt);
      document.getElementById("ql-root")?.remove();
      document.getElementById("ql-styles")?.remove();
    }, { once: true });

    // ── Click delegation ─────────────────────────────────────────────────
    document.querySelector(".aurora-page")?.addEventListener("click", async (e) => {
      const action = e.target.closest("[data-action]")?.getAttribute("data-action");
      if (!action) return;
      if (action === "dash-go-aura")       { e.preventDefault(); navigate("aura"); }
      if (action === "dash-go-habits")     { e.preventDefault(); navigate("habits"); }
      if (action === "dash-go-treasury")   { e.preventDefault(); navigate("treasury"); }
      if (action === "dash-go-journal")    { e.preventDefault(); navigate("journal"); }
      if (action === "dash-go-lines")      { e.preventDefault(); navigate("lines"); }
      if (action === "dash-go-reset")      { e.preventDefault(); navigate("reset"); }
      if (action === "welcome-onboard")    { e.preventDefault(); navigate("onboarding"); }
      if (action === "dash-evening-yes") {
        e.preventDefault();
        setEvening(true);
        // Optimistic update — show YES badge, hide prompt
        const bannerEl = document.getElementById("reflPromptBanner");
        const intentEl = document.getElementById("intentionStrip");
        const todayR   = getTodayReflection();
        if (bannerEl) bannerEl.style.display = "none";
        if (intentEl && todayR?.morning) {
          intentEl.style.display = "block";
          intentEl.innerHTML = `
            <div class="tile is-magnetic" style="padding:22px 28px;display:flex;align-items:center;gap:18px;">
              <div class="eyebrow" style="flex-shrink:0;">Today's intention</div>
              <p style="flex:1;font-size:17px;font-weight:500;color:var(--text-primary);letter-spacing:-0.005em;font-style:italic;">"${escapeHtml(todayR.morning)}"</p>
              <span style="padding:3px 10px;border-radius:999px;background:rgba(52,211,153,0.18);color:#34d399;font-size:11px;font-weight:500;letter-spacing:0.04em;">YES</span>
            </div>`;
        }
      }
      if (action === "dash-evening-no") {
        e.preventDefault();
        setEvening(false);
        // Optimistic update — show NO badge, hide prompt
        const bannerEl = document.getElementById("reflPromptBanner");
        const intentEl = document.getElementById("intentionStrip");
        const todayR   = getTodayReflection();
        if (bannerEl) bannerEl.style.display = "none";
        if (intentEl && todayR?.morning) {
          intentEl.style.display = "block";
          intentEl.innerHTML = `
            <div class="tile is-magnetic" style="padding:22px 28px;display:flex;align-items:center;gap:18px;">
              <div class="eyebrow" style="flex-shrink:0;">Today's intention</div>
              <p style="flex:1;font-size:17px;font-weight:500;color:var(--text-primary);letter-spacing:-0.005em;font-style:italic;">"${escapeHtml(todayR.morning)}"</p>
              <span style="padding:3px 10px;border-radius:999px;background:rgba(251,113,133,0.18);color:#fb7185;font-size:11px;font-weight:500;letter-spacing:0.04em;">NO</span>
            </div>`;
        }
      }
    });

    // ── Load data ────────────────────────────────────────────────────────
    const [habits, expenses, wallet, journals, wishlist, habitStreaks] = await Promise.all([
      api("/habits"), api("/expenses"), api("/wallet"), api("/journals"), api("/wishlist"),
      api("/habits/streaks"),
    ]);

    // ── Mount quick-log bar ──────────────────────────────────────────────
    mountQuickLog(habits);

    // ── Welcome banner ────────────────────────────────────────────────────
    const onboarded = localStorage.getItem("lifeos_onboarded") === "1";
    const hasAnyData = (habits?.length||0)+(expenses?.length||0)+(journals?.length||0)+(wishlist?.length||0) > 0;
    const banner = document.getElementById("welcomeBanner");
    if (banner && !onboarded && !hasAnyData) banner.style.display = "block";

    // ── Reflection ritual ─────────────────────────────────────────────────
    startScheduler();
    const todayRefl      = getTodayReflection();
    const pending        = pendingPrompt();
    const promptBannerEl = document.getElementById("reflPromptBanner");
    const intentionEl    = document.getElementById("intentionStrip");

    if (pending === "evening" && todayRefl?.morning && promptBannerEl) {
      promptBannerEl.style.display = "block";
      const s = getReflSettings();
      promptBannerEl.innerHTML = `
        <div class="tile tile-lg" style="padding:28px;">
          <div class="eyebrow" style="margin-bottom:14px;">Evening · ${formatTime(s.eveningHour,s.eveningMinute)}</div>
          <h2 class="t-h2" style="margin-bottom:6px;">Did today become that?</h2>
          <p class="t-body" style="font-style:italic;color:var(--text-secondary);margin-bottom:18px;">"${escapeHtml(todayRefl.morning)}"</p>
          <div style="display:flex;gap:8px;">
            <button class="btn-primary" data-action="dash-evening-yes">Yes</button>
            <button class="btn-ghost"   data-action="dash-evening-no">No</button>
          </div>
        </div>`;
    } else if (todayRefl?.morning && intentionEl) {
      intentionEl.style.display = "block";
      const badge = todayRefl.evening===1
        ? `<span style="padding:3px 10px;border-radius:999px;background:rgba(52,211,153,0.18);color:#34d399;font-size:11px;font-weight:500;letter-spacing:0.04em;">YES</span>`
        : todayRefl.evening===0
        ? `<span style="padding:3px 10px;border-radius:999px;background:rgba(251,113,133,0.18);color:#fb7185;font-size:11px;font-weight:500;letter-spacing:0.04em;">NO</span>`
        : `<span style="padding:3px 10px;border-radius:999px;background:var(--fill-06);color:var(--text-tertiary);font-size:11px;font-weight:500;letter-spacing:0.04em;">PENDING</span>`;
      intentionEl.innerHTML = `
        <div class="tile is-magnetic" style="padding:22px 28px;display:flex;align-items:center;gap:18px;">
          <div class="eyebrow" style="flex-shrink:0;">Today's intention</div>
          <p style="flex:1;font-size:17px;font-weight:500;color:var(--text-primary);letter-spacing:-0.005em;font-style:italic;">"${escapeHtml(todayRefl.morning)}"</p>
          ${badge}
        </div>`;
    }

    // ── Weekly insight ────────────────────────────────────────────────────
    const insightEl = document.getElementById("insightStrip");
    let insight = getCurrentInsight();
    if (!insight) insight = localInsightFallback();
    if (insight && insightEl) {
      insightEl.style.display = "block";
      insightEl.innerHTML = `
        <div class="tile is-magnetic" style="padding:22px 28px;display:flex;align-items:center;gap:18px;">
          <span class="eyebrow" style="flex-shrink:0;">This week</span>
          <p style="flex:1;font-size:15px;color:var(--text-primary);line-height:1.5;letter-spacing:-0.005em;">${escapeHtml(insight.text)}</p>
        </div>`;
    }

    // ── Today's spend ────────────────────────────────────────────────────
    const today = todayKey();
    const todaysExp  = (expenses||[]).filter(e => (e.date||"").startsWith(today));
    const spentToday = todaysExp.reduce((s, e) => s + Number(e.amount||0), 0);
    // Clear wallet skeleton then ticker-animate to the real value
    const wn = document.getElementById("walletToday");
    if (wn) { wn.innerHTML = "0"; tickerTo(wn, spentToday, { fmt: v => Math.round(v).toLocaleString("en-IN") }); }

    const dailyBudget = dailyBudgetOf(wallet);
    const pct = dailyBudget > 0 ? Math.min(100, Math.round((spentToday / dailyBudget) * 100)) : 0;
    const subEl = document.getElementById("walletSub");
    if (subEl) {
      if      (spentToday === 0)       subEl.textContent = "No spend today. Quiet wallet.";
      else if (todaysExp.length === 1) subEl.textContent = `One transaction · ${todaysExp[0].title||"expense"}.`;
      else                             subEl.textContent = `${todaysExp.length} transactions today.`;
    }
    const barEl = document.getElementById("walletBar");
    if (barEl) setTimeout(()=>{ barEl.style.width=pct+"%"; },100);
    const bt = document.getElementById("walletBudgetText"); const pe = document.getElementById("walletPct");
    if (bt) bt.textContent = dailyBudget>0 ? `${fmtINR(spentToday)} of ${fmtINR(dailyBudget)} daily` : `${fmtINR(spentToday)} spent`;
    if (pe) pe.textContent = dailyBudget>0 ? pct+"%" : "—";

    // ── Pulse ─────────────────────────────────────────────────────────────
    const habitsArr = habits||[];
    const { done, pct: hpct } = todayCompletion(habitsArr);
    // sp() clears the skeleton span (innerHTML) and sets the real value
    const sp = (k, v, p) => {
      const ve = document.querySelector(`[data-pulse="${k}"]`);
      if (ve) ve.textContent = v; // textContent replaces inner skeleton span
      const be = document.querySelector(`[data-pulse-bar="${k}"]`);
      if (be) setTimeout(() => be.style.width = p + "%", 200);
    };
    sp("workout", "—", 0); sp("calories", "—", 0); sp("sleep", "—", 0);
    sp("habits", `${done}/${habitsArr.length}`, hpct);

    // ── Hero summary — replace skeleton with real data ────────────────────
    const sumEl      = document.getElementById("dashSummary");
    const sumSkelEl  = document.getElementById("dashSummarySkeleton");
    if (sumEl) {
      // Show-up streak (≥1 habit/day) — derived live from habit_completions.
      const streak = habitStreaks ? Number(habitStreaks.showUpStreak||0)
                                  : Math.max(...habitsArr.map(h=>Number(h.currentStreak||0)),0);
      const parts  = [];
      if (streak>0)         parts.push(`<b>${streak}-day</b> streak`);
      if (habitsArr.length) parts.push(`<b>${done} of ${habitsArr.length}</b> habits done`);
      if (dailyBudget>0)    parts.push(`<b>${fmtINR(Math.max(0,dailyBudget-spentToday))}</b> left today`);
      sumEl.innerHTML   = parts.length ? parts.join(" · ") : `<span class="t-dim">A blank canvas. What will you do today?</span>`;
      sumEl.style.color = "var(--text-secondary)";
      sumEl.style.display = "inline";
    }
    if (sumSkelEl) sumSkelEl.style.display = "none";

    // ── Aura preview — shared formulas (lib/score.js), same as the Aura page
    const dis = disciplineScore(habitsArr);
    const min = mindfulnessScore(journals);
    const isc = intentScore(expenses, wallet);
    // Replace aura skeletons with real values
    const sn = (id, v) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.innerHTML = ""; // clear skeleton
      tickerTo(el, v, { fmt: x => Math.round(x) + "%" });
    };
    const ve = document.getElementById("auraVibe");
    const be = document.getElementById("auraBrief");
    if (!hasAnyData) {
      // Fresh account — a wall of 0% reads as "broken", not "calm".
      // Show a quiet invitation instead of dead metrics.
      ["auraDis","auraMin","auraInt"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = "—";
      });
      applyAura({ dis: 0, min: 0, int: 0 });
      if (ve) ve.textContent = "Ready.";
      if (be) be.textContent = "Tick your first habit and the orb wakes up.";
    } else {
      sn("auraDis", dis); sn("auraMin", min); sn("auraInt", isc);
      applyAura({ dis, min, int: isc });
      const avg = (dis + min + isc) / 3;
      if (ve) ve.textContent = avg>=80?"Radiant.":avg>=65?"Focused.":avg>=45?"Steady.":avg>=25?"Drifting.":"Quiet.";
      if (be) be.textContent = avg>=80?"Discipline up, distractions down. A great day.":avg>=65?"Focused. The shape of a productive day.":avg>=45?"Holding steady. Small wins compound.":avg>=25?"Reset gently. One small win starts the climb.":"Begin. The system is ready when you are.";
    }

    // ── Lines — replace skeleton with real data ────────────────────────────
    const lt = document.getElementById("linesText");
    const ls = document.getElementById("linesStreak");
    const lc = document.getElementById("linesCta");
    try {
      const { getDefinitions, getTodayStatus, streakOf } = await import("../lib/lines.js");
      const defs = getDefinitions();
      const ts   = getTodayStatus();
      if (!defs.length) {
        if (lt) lt.textContent = "No lines yet. Constraints, not goals.";
        if (lc) lc.innerHTML = `+ Add line`;
      } else {
        const ans = Object.keys(ts).length;
        const kpt = Object.values(ts).filter(v => v === "kept").length;
        const ms  = Math.max(0, ...defs.map(d => streakOf(d.id)));
        if (lt) lt.innerHTML = ans === 0
          ? `<b>${defs.length}</b> line${defs.length === 1 ? "" : "s"} · check in for today`
          : `<b>${kpt} of ${ans}</b> kept today${kpt === ans ? " · clean record" : ""}`;
        if (ls && ms > 0) { ls.textContent = `${ms}-day streak`; ls.style.display = "block"; }
        if (lc) lc.innerHTML = `Lines <span class="material-symbols-outlined disclosure-chevron">chevron_right</span>`;
      }
    } catch {}

    // ── Memory — replace skeletons with real data (or empty state) ─────────
    const latest = (journals || [])[0];
    const mt = document.getElementById("memoryTitle");
    const mb = document.getElementById("memoryBody");
    if (latest) {
      if (mt) mt.textContent = latest.title || "Untitled entry";
      if (mb) {
        mb.style.webkitLineClamp = "3";
        mb.style.webkitBoxOrient = "vertical";
        mb.style.overflow = "hidden";
        mb.style.display  = "-webkit-box";
        mb.textContent = (latest.body || "").slice(0, 280) || "—";
      }
    } else {
      // True empty state — no skeleton, a real message
      if (mt) mt.textContent = "";
      if (mb) {
        mb.style.display = "block";
        mb.innerHTML = `<span class="t-dim">No entries yet. Write your first moment.</span>`;
      }
    }
  },
};

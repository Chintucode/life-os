import { navigate } from "../lib/router.js";
import { getToken } from "../lib/auth.js";
import { consumeIntent } from "../components/commandPalette.js";

// ── API helper ──────────────────────────────────────────────────────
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
    if (method === "DELETE") return { ok: true };
    if (method === "PUT")    { try { return await res.json(); } catch { return { ok: true }; } }
    return await res.json();
  } catch { return null; }
}

// ── Helpers ─────────────────────────────────────────────────────────
function escapeHtml(s) {
  return String(s || "").replaceAll("&","&amp;").replaceAll("<","&lt;")
    .replaceAll(">","&gt;").replaceAll('"',"&quot;");
}
function isoLocal(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function todayKey() { return isoLocal(new Date()); }
// Parse a YYYY-MM-DD key into a *local* Date (no timezone drift).
function parseKey(key) {
  const [y, m, d] = String(key).slice(0, 10).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
// Normalise any entry's stored date into a YYYY-MM-DD day key.
function dayKeyOf(entry) {
  const d = entry.entry_date || entry.entryDate || entry.date || "";
  if (/^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
  const dt = new Date(d);
  return isNaN(dt) ? "" : isoLocal(dt);
}
function fmtShort(key) {
  return parseKey(key).toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" });
}
function relTime(d) {
  if (!d) return "";
  const base = /^\d{4}-\d{2}-\d{2}/.test(d) ? parseKey(d).getTime() : new Date(d).getTime();
  const ms = Date.now() - base;
  const days = Math.floor(ms / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7)   return `${days}d ago`;
  if (days < 30)  return `${Math.floor(days / 7)}w ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}
// Day divider label: a relative word + the full date.
function dayLabel(key) {
  const t = todayKey();
  const yKey = isoLocal(new Date(Date.now() - 86400000));
  let rel;
  if (key === t)        rel = "Today";
  else if (key === yKey) rel = "Yesterday";
  else                   rel = parseKey(key).toLocaleDateString("en-US", { weekday: "long" });
  const date = parseKey(key).toLocaleDateString("en-US", { day: "numeric", month: "long" });
  return { rel, date };
}

const MOODS = [
  { v: 1, label: "Heavy",   color: "#fb7185" },
  { v: 2, label: "Low",     color: "#fbbf24" },
  { v: 3, label: "Steady",  color: "#a78bfa" },
  { v: 4, label: "Good",    color: "#60a5fa" },
  { v: 5, label: "Radiant", color: "#34d399" },
];
function moodOf(v) { return MOODS.find(m => m.v === Number(v)) || null; }

// Aura dot — the signature mood marker. A soft colored glow, no emoji.
function moodDot(v, size = 10) {
  const m = moodOf(v);
  if (!m) return `<span style="display:inline-block;width:${size}px;height:${size}px;border-radius:50%;background:transparent;border:1px solid var(--line-soft);flex-shrink:0;"></span>`;
  const glow = Math.round(size * 0.9);
  return `<span aria-hidden="true" style="display:inline-block;width:${size}px;height:${size}px;border-radius:50%;background:${m.color};box-shadow:0 0 ${glow}px ${m.color}88,0 0 ${glow * 2}px ${m.color}33;flex-shrink:0;"></span>`;
}

// ── Toast (isolated) ────────────────────────────────────────────────
function toast(msg) {
  document.querySelector(".j2-toast")?.remove();
  const t = document.createElement("div");
  t.className = "j2-toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

// ── State ───────────────────────────────────────────────────────────
let _entries = [];
let _byDay = new Map();          // "YYYY-MM-DD" -> [entries]
let _searchQuery = "";
let _expandedId = null;          // entry expanded inline for reading
let _composing = false;          // is the inline composer open?
let _composeEditId = null;       // null = new entry, else editing this id
let _composeMood = 3;
let _composeDate = todayKey();
let _composeImages = [];         // JPEG data URLs attached to the draft

function indexEntries() {
  _byDay = new Map();
  for (const e of _entries) {
    const k = dayKeyOf(e);
    if (!k) continue;
    if (!_byDay.has(k)) _byDay.set(k, []);
    _byDay.get(k).push(e);
  }
}

// ════════════════════════════════════════════════════════════════════
// PAGE
// ════════════════════════════════════════════════════════════════════
export const journalPage = {
  id: "journal",
  title: "Life OS — Memory",

  render() {
    return `
      <style>
        .j2-toast {
          position: fixed; bottom: 100px; left: 50%; transform: translateX(-50%);
          background: var(--bg-glass-strong); color: var(--text-primary);
          border: 1px solid var(--line-soft); backdrop-filter: blur(24px);
          padding: 9px 18px; border-radius: 999px;
          font-size: 13px; z-index: 99999; white-space: nowrap;
          animation: j2-up 0.22s var(--ease-out);
        }
        @keyframes j2-up {
          from { opacity: 0; transform: translate(-50%, 8px); }
          to   { opacity: 1; transform: translate(-50%, 0); }
        }

        /* Two-column editorial layout: wide feed + sticky rail. */
        #jFeed {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 300px;
          gap: 72px;
          align-items: start;
          max-width: 1080px;
        }
        #jMain { min-width: 0; max-width: 680px; }
        #jRail { position: sticky; top: 88px; display: flex; flex-direction: column; gap: 14px; }
        @media (max-width: 1023px) {
          #jFeed { display: block; }
          #jRail { position: static; margin-top: 48px; }
        }

        .jr-card {
          background: var(--bg-elev-1); border: 1px solid var(--line-hairline);
          border-radius: var(--r-lg); padding: 20px 22px;
        }
        .jr-eyebrow {
          font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase;
          color: var(--text-tertiary); font-weight: 500; margin-bottom: 14px;
        }
        .jr-week { display: flex; justify-content: space-between; }
        .jr-week .d { display: flex; flex-direction: column; align-items: center; gap: 8px; }
        .jr-week .d span.lbl { font-size: 10px; font-weight: 600; color: var(--text-quaternary); letter-spacing: 0.05em; }
        .jr-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 14px 10px; }
        .jr-stat .n { font-size: 24px; font-weight: 650; letter-spacing: -0.02em; color: var(--text-primary); font-variant-numeric: tabular-nums; }
        .jr-stat .l { font-size: 11px; color: var(--text-tertiary); margin-top: 2px; }
        .jr-photos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .jr-photos img {
          width: 100%; aspect-ratio: 1/1; object-fit: cover; border-radius: 10px;
          border: 1px solid var(--line-hairline); cursor: pointer; display: block;
          transition: transform 0.18s var(--ease-out), opacity 0.18s;
        }
        .jr-photos img:hover { transform: scale(1.04); opacity: 0.9; }
        /* Reflect strip — quiet, editorial, found in one glance */
        .j-reflect {
          display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
          margin-top: 22px;
        }
        .j-reflect-label {
          font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase;
          color: var(--text-quaternary); font-weight: 600;
        }
        .j-reflect-link {
          display: inline-flex; align-items: center; gap: 6px;
          font-size: 14px; color: var(--text-secondary); text-decoration: none;
          transition: color 0.18s var(--ease-out);
        }
        .j-reflect-link span { font-size: 13px; }
        .j-reflect-link:hover { color: var(--text-primary); }
        .j-reflect-sep { width: 1px; height: 12px; background: var(--line-soft); }
        @media (max-width: 540px) { .j-reflect-sep { display: none; } }

        .jr-link {
          display: flex; align-items: center; justify-content: space-between; gap: 10px;
          background: var(--bg-elev-1); border: 1px solid var(--line-hairline);
          border-radius: var(--r-lg); padding: 16px 20px; text-decoration: none;
          transition: border-color 0.2s var(--ease-out), background 0.2s var(--ease-out);
        }
        .jr-link:hover { border-color: var(--line-soft); background: var(--fill-03); }
        .jr-otd { transition: border-color 0.2s var(--ease-out), background 0.2s var(--ease-out); }
        .jr-otd:hover { border-color: var(--line-soft); background: var(--fill-03); }
        .jr-link .t { font-size: 14px; font-weight: 600; color: var(--text-primary); }
        .jr-link .s { font-size: 12px; color: var(--text-tertiary); margin-top: 2px; }
        .jr-link .material-symbols-outlined { color: var(--text-tertiary); font-size: 18px; flex-shrink: 0; }

        /* ── New-entry trigger ───────────────────────────── */
        .jf-newtile {
          width: 100%; display: flex; align-items: center; gap: 16px;
          padding: 20px 22px; border-radius: var(--r-lg);
          background: var(--bg-elev-1); border: 1px solid var(--line-hairline);
          color: var(--text-primary); font-family: inherit; cursor: pointer;
          text-align: left; transition: border-color 0.2s var(--ease-out), background 0.2s var(--ease-out);
        }
        .jf-newtile:hover { border-color: var(--line-soft); background: var(--fill-03); }
        .jf-newtile .jf-newdot {
          width: 30px; height: 30px; border-radius: 50%; flex-shrink: 0;
          background: linear-gradient(135deg, var(--aurora-1), var(--aurora-2));
          box-shadow: 0 0 18px var(--aurora-glow);
          display: grid; place-items: center; color: var(--check-on-accent);
        }
        .jf-newtext { flex: 1; font-size: 16px; color: var(--text-secondary); }
        .jf-newcta {
          display: inline-flex; align-items: center; gap: 4px;
          font-size: 13px; font-weight: 600; color: var(--text-tertiary);
        }

        /* ── Inline composer ─────────────────────────────── */
        .jf-composer {
          border-radius: var(--r-lg); background: var(--bg-elev-1);
          border: 1px solid var(--line-soft); padding: 26px 26px 16px;
          animation: jf-expand 0.3s var(--ease-out);
        }
        @keyframes jf-expand { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
        .jf-c-eyebrow {
          font-size: 11px; font-weight: 600; letter-spacing: 0.14em;
          text-transform: uppercase; color: var(--text-quaternary); margin-bottom: 16px;
        }
        .jf-c-title, .jf-c-body {
          width: 100%; background: transparent; border: none; outline: none;
          box-shadow: none !important; -webkit-appearance: none; appearance: none;
          color: var(--text-primary); font-family: inherit; padding: 0;
          resize: none; display: block;
        }
        .jf-c-title {
          font-size: 26px; font-weight: 700; letter-spacing: -0.02em;
          line-height: 1.25; margin-bottom: 14px;
        }
        .jf-c-body {
          font-size: 17px; font-weight: 400; line-height: 1.7;
          color: var(--text-secondary); min-height: 150px; margin-bottom: 20px;
        }
        .jf-c-title::placeholder, .jf-c-body::placeholder { color: var(--text-quaternary); }
        .jf-c-moodcap { font-size: 13px; color: var(--text-tertiary); margin-bottom: 10px; }
        .jf-c-moods { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 22px; }
        .jf-c-mood {
          padding: 7px 14px; border-radius: 999px; border: 1px solid var(--line-soft);
          background: transparent; color: var(--text-secondary);
          font-size: 13px; font-weight: 500; font-family: inherit; cursor: pointer;
          display: inline-flex; align-items: center; gap: 8px;
          transition: all 0.2s var(--ease-out);
        }
        .jf-c-mood:hover { border-color: var(--line-strong); color: var(--text-primary); }
        .jf-c-divider { height: 1px; background: var(--line-hairline); margin: 0 -26px 14px; }
        .jf-c-bar { display: flex; align-items: center; gap: 12px; }
        .jf-mic {
          width: 42px; height: 42px; border-radius: 50%; border: none; flex-shrink: 0;
          background: linear-gradient(135deg, var(--aurora-2), var(--aurora-1));
          color: white; cursor: pointer; display: grid; place-items: center;
          box-shadow: 0 4px 16px rgba(129,140,248,0.32);
          transition: transform 0.16s, box-shadow 0.2s;
        }
        .jf-mic:hover  { transform: scale(1.06); }
        .jf-mic:active { transform: scale(0.94); }
        .jf-mic.listening {
          background: linear-gradient(135deg, #ef4444, #f87171);
        }
        /* The CSS pulse is a fallback. When the live audio meter is active
           (.metering) JS drives the glow via box-shadow each frame instead. */
        .jf-mic.listening:not(.metering) {
          animation: jf-mic-pulse 1.4s ease-in-out infinite;
        }
        .jf-mic.metering { animation: none; transition: box-shadow 0.07s linear, transform 0.16s; }
        @keyframes jf-mic-pulse {
          0%,100% { box-shadow: 0 0 0 0 rgba(239,68,68,0.5); }
          50%     { box-shadow: 0 0 0 12px rgba(239,68,68,0); }
        }
        .jf-mic-info { font-size: 11px; color: var(--text-tertiary); line-height: 1.4; flex: 1; min-width: 0; }
        .jf-mic-info b { color: var(--text-secondary); font-weight: 600; }
        .jf-c-datebtn {
          display: inline-flex; align-items: center; gap: 5px;
          background: transparent; border: none; padding: 2px 4px;
          font: inherit; color: var(--aurora-1); cursor: pointer;
          letter-spacing: inherit; text-transform: inherit; font-weight: inherit;
          border-radius: 6px; transition: background 0.15s var(--ease-out);
        }
        .jf-c-datebtn:hover { background: var(--fill-06); }
        .jf-c-photos { display: flex; gap: 10px; flex-wrap: wrap; }
        .jf-c-photos:not(:empty) { margin-bottom: 22px; }
        .jf-c-thumb {
          position: relative; width: 72px; height: 72px; border-radius: 12px;
          overflow: hidden; border: 1px solid var(--line-soft); flex-shrink: 0;
        }
        .jf-c-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .jf-c-thumb button {
          position: absolute; top: 4px; right: 4px; width: 20px; height: 20px;
          border-radius: 50%; border: none; background: rgba(0,0,0,0.65);
          color: #fff; font-size: 12px; line-height: 1; cursor: pointer;
          display: grid; place-items: center;
        }
        .jf-photo-btn {
          width: 42px; height: 42px; border-radius: 50%; flex-shrink: 0;
          border: 1px solid var(--line-soft); background: transparent;
          color: var(--text-secondary); cursor: pointer;
          display: grid; place-items: center;
          transition: all 0.16s var(--ease-out);
        }
        .jf-photo-btn:hover { color: var(--text-primary); border-color: var(--line-strong); }
        .jf-entry-photos {
          display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
          gap: 8px; padding: 0 0 16px 28px;
        }
        .jf-entry-photos img {
          width: 100%; aspect-ratio: 1 / 1; object-fit: cover;
          border-radius: 14px; border: 1px solid var(--line-hairline); display: block;
        }
        .jf-lang, .jf-polish {
          background: transparent; border: 1px solid var(--line-soft);
          color: var(--text-secondary); font-size: 12px; font-weight: 600;
          font-family: inherit; padding: 8px 13px; border-radius: 999px;
          cursor: pointer; flex-shrink: 0; white-space: nowrap;
          transition: all 0.16s var(--ease-out);
        }
        .jf-lang:hover, .jf-polish:hover { color: var(--text-primary); border-color: var(--line-strong); }
        .jf-polish { color: var(--aurora-1); border-color: var(--aurora-glow-soft); }
        .jf-polish:hover { color: var(--aurora-1); border-color: var(--aurora-2); }
        .jf-polish:disabled { opacity: 0.5; cursor: default; }
        .jf-c-wc {
          font-size: 12px; color: var(--text-quaternary); white-space: nowrap;
          font-variant-numeric: tabular-nums; flex-shrink: 0;
        }
        .jf-c-cancel {
          background: transparent; border: none; color: var(--text-tertiary);
          font-size: 14px; font-family: inherit; cursor: pointer; padding: 8px 6px;
          transition: color 0.18s; flex-shrink: 0;
        }
        .jf-c-cancel:hover { color: var(--text-primary); }
        .jf-c-save {
          background: var(--text-primary); border: none; color: var(--bg-canvas);
          font-size: 14px; font-weight: 600; font-family: inherit;
          padding: 9px 22px; border-radius: 999px; cursor: pointer; flex-shrink: 0;
          transition: opacity 0.18s, transform 0.1s;
        }
        .jf-c-save:hover  { opacity: 0.9; }
        .jf-c-save:active { transform: scale(0.97); }
        .jf-c-save:disabled { opacity: 0.4; cursor: default; }

        /* ── Search ──────────────────────────────────────── */
        .jf-search-wrap { position: relative; margin: 32px 0 8px; }
        .jf-search {
          width: 100%; padding: 11px 14px 11px 38px; background: var(--fill-04);
          border: 1px solid var(--line-hairline); border-radius: 12px;
          color: var(--text-primary); font-size: 14px; font-family: inherit; outline: none;
          box-sizing: border-box; transition: border-color 0.2s var(--ease-out);
        }
        .jf-search:focus { border-color: rgba(129,140,248,0.4); }
        .jf-search-icon {
          position: absolute; left: 14px; top: 50%; transform: translateY(-50%);
          color: var(--text-tertiary); pointer-events: none;
        }

        /* ── Day divider ─────────────────────────────────── */
        .jf-daydiv {
          display: flex; align-items: baseline; gap: 12px;
          margin: 40px 0 18px; padding-top: 24px;
          border-top: 1px solid var(--line-hairline);
        }
        .jf-daydiv:first-child { border-top: none; padding-top: 0; margin-top: 28px; }
        .jf-d-rel  { font-size: 22px; font-weight: 650; letter-spacing: -0.02em; color: var(--text-primary); }
        .jf-d-date { font-size: 13px; color: var(--text-tertiary); }

        /* ── Entry row ───────────────────────────────────── */
        .jf-entry {
          border-radius: 16px; transition: background 0.15s var(--ease-out);
          margin: 0 -14px; padding: 2px 14px;
        }
        .jf-entry.is-open { background: var(--fill-03); }
        .jf-entry-head {
          display: flex; gap: 14px; align-items: flex-start;
          padding: 14px 0; cursor: pointer;
        }
        .jf-entry:not(.is-open) .jf-entry-head:hover .jf-entry-title { color: var(--aurora-1); }
        .jf-dot { margin-top: 5px; flex-shrink: 0; }
        .jf-entry-main { flex: 1; min-width: 0; }
        .jf-entry-title { font-size: 16px; font-weight: 600; color: var(--text-primary); line-height: 1.32; transition: color 0.15s; }
        .jf-entry-preview {
          font-size: 14px; color: var(--text-secondary); line-height: 1.55; margin-top: 5px;
          display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
        }
        .jf-entry-meta {
          font-size: 11px; color: var(--text-tertiary); margin-top: 8px;
          letter-spacing: 0.05em; text-transform: uppercase;
        }
        .jf-entry-full {
          font-size: 16px; color: var(--text-secondary); line-height: 1.72;
          white-space: pre-wrap; word-wrap: break-word;
          padding: 2px 0 16px 28px;
        }
        .jf-entry-actions { display: flex; gap: 8px; padding: 0 0 16px 28px; }
        .jf-act {
          background: transparent; border: 1px solid var(--line-soft);
          color: var(--text-secondary); font-size: 13px; font-family: inherit;
          padding: 7px 16px; border-radius: 999px; cursor: pointer; transition: all 0.14s;
        }
        .jf-act:hover { color: var(--text-primary); border-color: var(--line-strong); }
        .jf-act.danger:hover { color: #fb7185; border-color: rgba(251,113,133,0.35); }

        .jf-empty { padding: 48px 0; text-align: center; color: var(--text-tertiary); font-size: 15px; }
      </style>

      <section class="fade-in-up" style="margin-bottom: 8px;">
        <div class="eyebrow" style="margin-bottom: 14px;">Memory</div>
        <h1 class="t-display">
          Memory.<br>
          <span style="color: var(--text-tertiary); font-weight: 500;">Everything worth keeping.</span>
        </h1>
        <p id="memSubtitle" class="t-body" style="max-width: 520px; margin-top: 18px;">
          <span class="t-dim">Loading…</span>
        </p>

        <!-- Reflect — the day / month / year ladder of looking back -->
        <div class="j-reflect">
          <span class="j-reflect-label">Reflect</span>
          <a class="j-reflect-link" href="#/reflections"><span>🌅</span> Today</a>
          <span class="j-reflect-sep"></span>
          <a class="j-reflect-link" href="#/wrapped"><span>🌙</span> This month</a>
          <span class="j-reflect-sep"></span>
          <a class="j-reflect-link" href="#/yearly_mirror"><span>✨</span> This year</a>
        </div>
      </section>

      <section class="reveal" style="margin-bottom: 120px;">
        <div id="jFeed">
          <div id="jMain">
            <div id="jComposeSlot" style="margin-top: 28px;"></div>
            <div id="jSearchSlot"></div>
            <div id="jStream"></div>
          </div>
          <aside id="jRail"></aside>
        </div>
      </section>
    `;
  },

  async afterRender() {
    _entries = await api("/journals") || [];
    indexEntries();
    _searchQuery = "";
    _expandedId = null;
    _composing = false;
    _composeEditId = null;

    renderComposeSlot();
    renderSearchSlot();
    renderStream();
    renderRail();
    updateSubtitle();

    // ⌘K "New journal entry" → open the composer directly
    if (consumeIntent()?.type === "newEntry") openComposer(null);

    requestAnimationFrame(() => {
      document.querySelectorAll(".reveal:not(.is-visible)").forEach(el => el.classList.add("is-visible"));
    });

    const feed = document.getElementById("jFeed");
    feed?.addEventListener("click", onFeedClick);
    feed?.addEventListener("input", (e) => {
      if (e.target.id === "j2cBody") {
        updateWc();
        // Manual edits invalidate the polish-undo snapshot.
        if (_prePolish !== null) {
          _prePolish = null;
          const pb = document.getElementById("j2cPolish");
          if (pb) pb.textContent = "✦ Polish";
        }
      }
      if (e.target.id === "memSearch") { _searchQuery = e.target.value.trim().toLowerCase(); renderStream(); }
    });

    const handleKey = (e) => {
      if (["INPUT", "TEXTAREA"].includes(e.target.tagName)) {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && _composing) {
          e.preventDefault(); saveComposer();
        }
        return;
      }
      if (e.key === "n" || e.key === "N") { e.preventDefault(); openComposer(null); }
      if (e.key === "/") { e.preventDefault(); document.getElementById("memSearch")?.focus(); }
      if (e.key === "Escape" && _composing) { e.preventDefault(); closeComposer(); }
    };
    document.addEventListener("keydown", handleKey);
    window.addEventListener("hashchange", () => {
      document.removeEventListener("keydown", handleKey);
      stopVoice();
    }, { once: true });
  },
};

// ════════════════════════════════════════════════════════════════════
// FEED EVENT DELEGATION
// ════════════════════════════════════════════════════════════════════
function onFeedClick(e) {
  // Order matters: check inner controls before the row toggle.
  if (e.target.closest('[data-jf="new"]'))    { openComposer(null); return; }
  if (e.target.closest('[data-jf="cancel"]')) {
    const t = document.getElementById("j2cTitle")?.value.trim();
    const b = document.getElementById("j2cBody")?.value.trim();
    if ((t || b) && !confirm("Discard this entry?")) return;
    closeComposer(); return;
  }
  if (e.target.closest('[data-jf="save"]'))   { saveComposer(); return; }
  if (e.target.closest('[data-jf="mic"]'))    {
    const ta = document.getElementById("j2cBody");
    if (_composeListening) stopVoice(); else startVoice(ta);
    return;
  }
  if (e.target.closest('[data-jf="lang"]'))   { toggleVoiceLang(); return; }
  if (e.target.closest('[data-jf="polish"]')) { polishBody(); return; }
  if (e.target.closest('[data-jf="photo"]'))  { document.getElementById("j2cPhotoInput")?.click(); return; }
  if (e.target.closest('[data-jf="date"]'))   {
    const inp = document.getElementById("j2cDateInput");
    if (inp) { try { inp.showPicker(); } catch { inp.click(); } }
    return;
  }
  const rmPhoto = e.target.closest("[data-rmphoto]");
  if (rmPhoto) {
    _composeImages.splice(Number(rmPhoto.dataset.rmphoto), 1);
    refreshPhotoStrip();
    return;
  }
  const chip = e.target.closest("[data-mv]");
  if (chip) { selectMood(Number(chip.dataset.mv)); return; }

  const editBtn = e.target.closest("[data-edit]");
  if (editBtn) { openComposer(editBtn.dataset.edit); return; }
  const delBtn = e.target.closest("[data-del]");
  if (delBtn) { deleteEntry(delBtn.dataset.del); return; }

  // Rail photo → open its entry in the feed
  const railPhoto = e.target.closest("[data-railphoto]");
  if (railPhoto) {
    _expandedId = railPhoto.dataset.railphoto;
    _searchQuery = "";
    const s = document.getElementById("memSearch");
    if (s) s.value = "";
    renderStream();
    document.querySelector(".jf-entry.is-open")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  const row = e.target.closest("[data-open]");
  if (row) {
    const id = row.dataset.open;
    _expandedId = (_expandedId === id) ? null : id;
    renderStream();
    return;
  }
}

// ════════════════════════════════════════════════════════════════════
// COMPOSER (inline)
// ════════════════════════════════════════════════════════════════════
const MAX_PHOTOS = 4;

function photoStripHTML() {
  return _composeImages.map((src, i) => `
    <div class="jf-c-thumb">
      <img src="${src}" alt="Attached photo ${i + 1}">
      <button type="button" data-rmphoto="${i}" aria-label="Remove photo">✕</button>
    </div>`).join("");
}

function refreshPhotoStrip() {
  const strip = document.getElementById("j2cPhotos");
  if (strip) strip.innerHTML = photoStripHTML();
}

// Downscale + JPEG-compress so entries stay light (the column is LONGTEXT,
// but multi-MB camera originals would make every /journals load crawl).
function compressImage(file, maxDim = 1280, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width  = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });
}

async function addPhotos(fileList) {
  const files = [...fileList].filter(f => f.type.startsWith("image/"));
  if (!files.length) return;
  if (_composeImages.length >= MAX_PHOTOS) { toast(`Up to ${MAX_PHOTOS} photos per entry`); return; }
  for (const f of files.slice(0, MAX_PHOTOS - _composeImages.length)) {
    try { _composeImages.push(await compressImage(f)); }
    catch { toast("Couldn't read that image"); }
  }
  refreshPhotoStrip();
}

function renderComposeSlot() {
  const slot = document.getElementById("jComposeSlot");
  if (!slot) return;

  if (!_composing) {
    slot.innerHTML = `
      <button class="jf-newtile" data-jf="new">
        <span class="jf-newdot">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>
        </span>
        <span class="jf-newtext">What's on your mind?</span>
        <span class="jf-newcta">Write<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4l4 4-4 4"/></svg></span>
      </button>`;
    return;
  }

  const editing = _composeEditId != null;
  const existing = editing ? _entries.find(x => String(x.id) === String(_composeEditId)) : null;
  const title = editing ? (existing?.title || "") : "";
  const body  = editing ? (existing?.body  || "") : "";

  slot.innerHTML = `
    <div class="jf-composer">
      <div class="jf-c-eyebrow" style="display:flex;align-items:center;gap:8px;">
        <span>${editing ? "Editing" : "New entry"} ·</span>
        <button type="button" class="jf-c-datebtn" data-jf="date" title="Change date">
          <span id="j2cDateLabel">${fmtShort(_composeDate)}</span>
          <span class="material-symbols-outlined" style="font-size:14px;">calendar_today</span>
        </button>
        <input type="date" id="j2cDateInput" value="${_composeDate}" max="${todayKey()}"
          style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;">
      </div>
      <input class="jf-c-title" id="j2cTitle" type="text" placeholder="Title"
        value="${escapeHtml(title)}" autocomplete="off" autocapitalize="sentences">
      <textarea class="jf-c-body" id="j2cBody" rows="6"
        placeholder="Write what happened, how it felt, what you want to remember…"
        autocapitalize="sentences" autocorrect="on" spellcheck="true">${escapeHtml(body)}</textarea>

      <div class="jf-c-moodcap">How are you feeling?</div>
      <div class="jf-c-moods" id="j2cMoodRow">
        ${MOODS.map(m => {
          const sel = m.v === _composeMood;
          const style = sel ? `background:${m.color}22;border-color:${m.color};color:${m.color};` : "";
          return `<button class="jf-c-mood ${sel ? "on" : ""}" data-mv="${m.v}" data-color="${m.color}" style="${style}">${moodDot(m.v, 9)}<span>${m.label}</span></button>`;
        }).join("")}
      </div>

      <div class="jf-c-photos" id="j2cPhotos">${photoStripHTML()}</div>
      <input type="file" id="j2cPhotoInput" accept="image/*" multiple style="display:none;">

      <div class="jf-c-divider"></div>
      <div class="jf-c-bar">
        <button class="jf-photo-btn" data-jf="photo" type="button" title="Attach photos" aria-label="Attach photos">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="4"/>
            <circle cx="9" cy="9" r="2"/>
            <path d="M21 15l-5-5L5 21"/>
          </svg>
        </button>
        <button class="jf-mic" id="j2cMic" data-jf="mic" type="button" title="Tap to dictate">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
            <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
            <line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>
          </svg>
        </button>
        <button class="jf-lang" id="j2cLang" data-jf="lang" type="button" title="Dictation language">
          ${getVoiceLang() === "te-IN" ? "తెలుగు" : "EN"}
        </button>
        <button class="jf-polish" id="j2cPolish" data-jf="polish" type="button" title="AI polish — fix punctuation & filler words">
          ✦ Polish
        </button>
        <div class="jf-mic-info" id="j2cMicInfo"><b>Tap to dictate</b></div>
        <span class="jf-c-wc" id="j2cWc">0 words</span>
        <button class="jf-c-cancel" data-jf="cancel" type="button">Cancel</button>
        <button class="jf-c-save" id="j2cSave" data-jf="save" type="button">${editing ? "Update" : "Save"}</button>
      </div>
    </div>`;

  const titleEl = document.getElementById("j2cTitle");
  const bodyEl  = document.getElementById("j2cBody");
  updateWc();
  document.getElementById("j2cPhotoInput")?.addEventListener("change", (e) => {
    addPhotos(e.target.files);
    e.target.value = ""; // allow re-picking the same file
  });
  document.getElementById("j2cDateInput")?.addEventListener("change", (e) => {
    const v = e.target.value;
    if (!v || v > todayKey()) return;
    _composeDate = v;
    const label = document.getElementById("j2cDateLabel");
    if (label) label.textContent = fmtShort(v);
  });
  setTimeout(() => { (editing && body) ? bodyEl?.focus() : titleEl?.focus(); }, 60);
}

function openComposer(editId) {
  _composing = true;
  _expandedId = null;
  _prePolish = null;
  if (editId != null) {
    const e = _entries.find(x => String(x.id) === String(editId));
    _composeEditId = editId;
    _composeMood = Number(e?.mood) || 3;
    _composeDate = dayKeyOf(e) || todayKey();
    _composeImages = Array.isArray(e?.images) ? e.images.slice() : [];
  } else {
    _composeEditId = null;
    _composeMood = 3;
    _composeDate = todayKey();
    _composeImages = [];
  }
  renderComposeSlot();
  renderStream();
  document.getElementById("jComposeSlot")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function closeComposer() {
  stopVoice();
  _composing = false;
  _composeEditId = null;
  _prePolish = null;
  _composeImages = [];
  renderComposeSlot();
}

function selectMood(v) {
  _composeMood = v;
  document.querySelectorAll(".jf-c-mood").forEach(c => {
    c.classList.remove("on");
    c.style.background = "transparent";
    c.style.borderColor = "var(--line-soft)";
    c.style.color = "var(--text-secondary)";
    if (Number(c.dataset.mv) === v) {
      const col = c.dataset.color;
      c.classList.add("on");
      c.style.background = col + "22";
      c.style.borderColor = col;
      c.style.color = col;
    }
  });
}

function updateWc() {
  const bodyEl = document.getElementById("j2cBody");
  const wcEl = document.getElementById("j2cWc");
  if (!wcEl) return;
  const text = (bodyEl?.value || "").trim();
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  wcEl.textContent = `${words} word${words === 1 ? "" : "s"}`;
}

async function saveComposer() {
  const titleEl = document.getElementById("j2cTitle");
  const bodyEl  = document.getElementById("j2cBody");
  const title = titleEl?.value.trim();
  const body  = bodyEl?.value.trim();
  if (!title && !body) { toast("Write something first"); return; }

  stopVoice();
  const btn = document.getElementById("j2cSave");
  const editing = _composeEditId != null;
  if (btn) { btn.disabled = true; btn.textContent = "Saving…"; }

  const payload = {
    title: title || "Untitled entry",
    body:  body  || "",
    mood:  _composeMood,
    entry_date: _composeDate,
    images: _composeImages,
  };

  let result;
  if (editing) result = await api(`/journals/${_composeEditId}`, "PUT", payload);
  else         result = await api("/journals", "POST", payload);

  if (result) {
    toast(editing ? "Updated ✓" : "Saved ✓");
    _entries = await api("/journals") || [];
    indexEntries();
    _searchQuery = "";
    const s = document.getElementById("memSearch");
    if (s) s.value = "";
    closeComposer();
    renderStream();
    renderRail();
    updateSubtitle();
  } else {
    if (btn) { btn.disabled = false; btn.textContent = editing ? "Update" : "Save"; }
    toast("Failed. Try again.");
  }
}

// ════════════════════════════════════════════════════════════════════
// STREAM (editorial feed)
// ════════════════════════════════════════════════════════════════════
function renderSearchSlot() {
  const slot = document.getElementById("jSearchSlot");
  if (!slot) return;
  if (!_entries.length) { slot.innerHTML = ""; return; }
  slot.innerHTML = `
    <div class="jf-search-wrap">
      <svg class="jf-search-icon" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6">
        <circle cx="7" cy="7" r="5"/><path d="M11 11l3 3" stroke-linecap="round"/>
      </svg>
      <input id="memSearch" class="jf-search" type="search" placeholder="Search memories" autocomplete="off" value="${escapeHtml(_searchQuery)}">
    </div>`;
}

function renderStream() {
  const stream = document.getElementById("jStream");
  if (!stream) return;

  if (!_entries.length) {
    stream.innerHTML = `<div class="jf-empty">Nothing yet — write your first memory above.</div>`;
    return;
  }

  // Search mode: flat, newest-first list of matches.
  if (_searchQuery) {
    const q = _searchQuery;
    const matches = _entries.filter(e =>
      (e.title || "").toLowerCase().includes(q) || (e.body || "").toLowerCase().includes(q)
    ).sort((a, b) => parseKey(dayKeyOf(b)).getTime() - parseKey(dayKeyOf(a)).getTime() || (b.id || 0) - (a.id || 0));

    stream.innerHTML = `
      <div class="jf-daydiv"><span class="jf-d-rel">Search</span><span class="jf-d-date">${matches.length} ${matches.length === 1 ? "result" : "results"}</span></div>
      ${matches.length ? matches.map(e => entryHTML(e, true)).join("") : `<div class="jf-empty">No memories match that search.</div>`}
    `;
    return;
  }

  // Normal mode: grouped by day, newest day first.
  const days = [..._byDay.keys()].sort((a, b) => parseKey(b).getTime() - parseKey(a).getTime());
  stream.innerHTML = days.map(key => {
    const { rel, date } = dayLabel(key);
    const entries = _byDay.get(key).slice().sort((a, b) => (b.id || 0) - (a.id || 0));
    return `
      <div class="jf-daydiv"><span class="jf-d-rel">${rel}</span><span class="jf-d-date">${date}</span></div>
      ${entries.map(e => entryHTML(e, false)).join("")}
    `;
  }).join("");
}

function entryHTML(e, showDate) {
  const open = String(e.id) === String(_expandedId);
  const mood = moodOf(e.mood);
  const body = (e.body || "").trim();
  const photos = Array.isArray(e.images) ? e.images : [];
  const preview = body.length > 170 ? body.slice(0, 170) + "…" : body;
  const metaParts = [];
  if (showDate) metaParts.push(fmtShort(dayKeyOf(e)));
  metaParts.push(mood ? mood.label : "No mood");
  if (photos.length) metaParts.push(`${photos.length} photo${photos.length === 1 ? "" : "s"}`);

  return `
    <div class="jf-entry ${open ? "is-open" : ""}">
      <div class="jf-entry-head" data-open="${e.id}">
        <span class="jf-dot">${moodDot(e.mood, 11)}</span>
        <div class="jf-entry-main">
          <div class="jf-entry-title">${escapeHtml(e.title || "Untitled entry")}</div>
          ${!open && preview ? `<div class="jf-entry-preview">${escapeHtml(preview)}</div>` : ""}
          ${!open ? `<div class="jf-entry-meta">${escapeHtml(metaParts.join(" · "))}</div>` : ""}
        </div>
      </div>
      ${open ? `
        ${body ? `<div class="jf-entry-full">${escapeHtml(body)}</div>` : ""}
        ${photos.length ? `<div class="jf-entry-photos">${photos.map((src, i) => `<img src="${src}" alt="Photo ${i + 1}" loading="lazy">`).join("")}</div>` : ""}
        <div class="jf-entry-actions">
          <button class="jf-act" data-edit="${e.id}">Edit</button>
          <button class="jf-act danger" data-del="${e.id}">Delete</button>
        </div>
      ` : ""}
    </div>`;
}

async function deleteEntry(id) {
  if (!confirm("Delete this entry? This can't be undone.")) return;
  const result = await api(`/journals/${id}`, "DELETE");
  if (result) {
    toast("Deleted");
    _entries = _entries.filter(e => String(e.id) !== String(id));
    _expandedId = null;
    indexEntries();
    renderSearchSlot();
    renderStream();
    renderRail();
    updateSubtitle();
  } else {
    toast("Failed. Try again.");
  }
}

// ════════════════════════════════════════════════════════════════════
// RIGHT RAIL — week strip, stats, photos, destinations
// ════════════════════════════════════════════════════════════════════
function journalDayStreak() {
  // Consecutive days with at least one entry, counting back from today
  // (an empty today doesn't break the streak yet).
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 730; i++) {
    const key = isoLocal(new Date(d.getTime() - i * 86400000));
    if (_byDay.has(key)) streak++;
    else if (i > 0) break;
  }
  return streak;
}

// "On this day" — surface a past entry from this same calendar date. Prefers
// year anniversaries (more meaningful), falls back to 6- and 1-month echoes.
function onThisDay() {
  const now = new Date();
  const pick = (entries) =>
    entries.slice().sort((a, b) => (b.id || 0) - (a.id || 0))
      .find(e => (e.title || "").trim() && e.title !== "Untitled entry") || entries[0];

  const probes = [];
  for (let y = 1; y <= 5; y++) probes.push({ y, label: y === 1 ? "One year ago" : `${y} years ago` });
  probes.push({ m: 6, label: "Six months ago" });
  probes.push({ m: 1, label: "One month ago" });

  for (const p of probes) {
    const d = new Date(now);
    if (p.y) d.setFullYear(now.getFullYear() - p.y);
    else d.setMonth(now.getMonth() - p.m);
    const key = isoLocal(d);
    const entries = _byDay.get(key);
    if (entries && entries.length) return { label: p.label, key, entry: pick(entries) };
  }
  return null;
}

function onThisDayHTML() {
  const otd = onThisDay();
  if (!otd) return "";
  const e = otd.entry;
  const firstLine = (e.body || "").split("\n").map(s => s.trim()).find(Boolean) || "";
  const preview = firstLine.length > 90 ? firstLine.slice(0, 90) + "…" : firstLine;
  return `
    <div class="jr-card jr-otd" data-railphoto="${e.id}" style="cursor:pointer;">
      <div class="jr-eyebrow" style="display:flex;align-items:center;gap:7px;">
        <span class="material-symbols-outlined" style="font-size:15px;color:var(--aurora-1);">history</span>
        On this day · ${otd.label}
      </div>
      <div style="display:flex;gap:11px;align-items:flex-start;">
        <span style="margin-top:4px;">${moodDot(e.mood, 10)}</span>
        <div style="min-width:0;">
          <div style="font-size:14px;font-weight:600;color:var(--text-primary);line-height:1.3;">${escapeHtml(e.title || "Untitled entry")}</div>
          ${preview ? `<div style="font-size:12px;color:var(--text-secondary);line-height:1.5;margin-top:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(preview)}</div>` : ""}
        </div>
      </div>
    </div>`;
}

function renderRail() {
  const rail = document.getElementById("jRail");
  if (!rail) return;

  // Last 7 days (ending today): weekday letter + that day's latest mood dot
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(Date.now() - i * 86400000);
    const key = isoLocal(dt);
    const entries = _byDay.get(key) || [];
    const latest = entries.slice().sort((a, b) => (b.id || 0) - (a.id || 0))[0];
    days.push({
      lbl: dt.toLocaleDateString("en-US", { weekday: "narrow" }),
      mood: latest ? latest.mood : null,
    });
  }

  const total = _entries.length;
  const last7 = _entries.filter(e => {
    const d = (Date.now() - parseKey(dayKeyOf(e)).getTime()) / 86400000;
    return d >= 0 && d <= 7;
  }).length;
  const photoCount = _entries.reduce((s, e) => s + (Array.isArray(e.images) ? e.images.length : 0), 0);
  const streak = journalDayStreak();

  // Recent photos: newest entries first, up to 6 thumbnails
  const photoCells = [];
  const sorted = _entries.slice().sort((a, b) =>
    parseKey(dayKeyOf(b)).getTime() - parseKey(dayKeyOf(a)).getTime() || (b.id || 0) - (a.id || 0));
  for (const e of sorted) {
    if (!Array.isArray(e.images)) continue;
    for (const src of e.images) {
      if (photoCells.length >= 6) break;
      photoCells.push(`<img src="${src}" alt="Journal photo" loading="lazy" data-railphoto="${e.id}">`);
    }
    if (photoCells.length >= 6) break;
  }

  rail.innerHTML = `
    ${onThisDayHTML()}

    <div class="jr-card">
      <div class="jr-eyebrow">This week</div>
      <div class="jr-week">
        ${days.map(d => `
          <span class="d">
            ${moodDot(d.mood, 12)}
            <span class="lbl">${d.lbl}</span>
          </span>`).join("")}
      </div>
    </div>

    <div class="jr-card">
      <div class="jr-eyebrow">At a glance</div>
      <div class="jr-stats">
        <div class="jr-stat"><div class="n">${total}</div><div class="l">${total === 1 ? "entry" : "entries"}</div></div>
        <div class="jr-stat"><div class="n">${last7}</div><div class="l">this week</div></div>
        <div class="jr-stat"><div class="n">${streak}</div><div class="l">day streak</div></div>
        <div class="jr-stat"><div class="n">${photoCount}</div><div class="l">${photoCount === 1 ? "photo" : "photos"}</div></div>
      </div>
    </div>

    ${photoCells.length ? `
    <div class="jr-card">
      <div class="jr-eyebrow">Recent photos</div>
      <div class="jr-photos">${photoCells.join("")}</div>
    </div>` : ""}
  `;
}

function updateSubtitle() {
  const el = document.getElementById("memSubtitle");
  if (!el) return;
  const total = _entries.length;
  el.style.color = "var(--text-secondary)";
  if (total === 0) {
    el.innerHTML = `<span class="t-dim">Nothing yet — your first memory is one line away.</span>`;
    return;
  }
  const last7 = _entries.filter(j => {
    const d = (Date.now() - parseKey(dayKeyOf(j)).getTime()) / 86400000;
    return d >= 0 && d <= 7;
  }).length;
  el.innerHTML = `<b>${total}</b> ${total === 1 ? "entry" : "entries"} · <b>${last7}</b> this week.`;
}

// ════════════════════════════════════════════════════════════════════
// Voice language (English / Telugu) + AI polish
// ════════════════════════════════════════════════════════════════════
const VOICE_LANG_KEY = "lifeos_voice_lang";
let _prePolish = null; // raw text kept for one-tap undo after polishing

function getVoiceLang() {
  return localStorage.getItem(VOICE_LANG_KEY) === "te-IN" ? "te-IN" : "en-US";
}

function toggleVoiceLang() {
  const next = getVoiceLang() === "te-IN" ? "en-US" : "te-IN";
  localStorage.setItem(VOICE_LANG_KEY, next);
  const btn = document.getElementById("j2cLang");
  if (btn) btn.textContent = next === "te-IN" ? "తెలుగు" : "EN";
  toast(next === "te-IN" ? "Dictation: తెలుగు" : "Dictation: English");
  // Restart the mic in the new language if it's currently running.
  if (_composeListening) {
    const ta = _voiceTextarea;
    stopVoice();
    startVoice(ta);
  }
}

async function polishBody() {
  const ta  = document.getElementById("j2cBody");
  const btn = document.getElementById("j2cPolish");
  if (!ta) return;

  // Second tap = undo back to the raw dictation.
  if (_prePolish !== null) {
    ta.value = _prePolish;
    _prePolish = null;
    if (btn) btn.textContent = "✦ Polish";
    updateWc();
    toast("Restored original");
    return;
  }

  const raw = ta.value.trim();
  if (!raw) { toast("Nothing to polish yet"); return; }

  stopVoice();
  if (btn) { btn.disabled = true; btn.textContent = "Polishing…"; }

  const res = await api("/ai/polish", "POST", { text: raw });

  if (btn) btn.disabled = false;
  if (res?.text) {
    _prePolish = raw;
    ta.value = res.text;
    updateWc();
    if (btn) btn.textContent = "↩ Undo";
    toast("Polished ✓");
  } else {
    if (btn) btn.textContent = "✦ Polish";
    toast("Polish failed — try again");
  }
}

// ════════════════════════════════════════════════════════════════════
// Voice / dictation
// ════════════════════════════════════════════════════════════════════
// Web Speech API on Chrome stops itself after short silences and drops any
// half-spoken word at that boundary. We work around it by:
//   • committing the live interim text BEFORE each restart (no lost words)
//   • restarting with a near-zero gap so it's deaf for as little as possible
//   • surviving no-speech / network / aborted blips instead of tearing down
//   • backing off when Chrome throttles rapid restarts (the "stuck loop")
//
// On top of that: live smart-formatting (spoken punctuation + sentence
// capitalisation, English only), caret-aware insertion, and a real audio-level
// meter so you can see the mic is actually hearing you.
let _composeRecognition = null;
let _composeListening = false;
let _voiceHead     = "";   // text before the insertion caret (fixed per session)
let _voiceTail     = "";   // text after the caret
let _voiceRaw      = "";   // accumulated RAW final transcript (pre-formatting)
let _voiceInterim  = "";   // live interim transcript (unformatted)
let _voiceTextarea = null;
let _voiceRestarts = [];
// Audio-level meter — a second getUserMedia stream + analyser.
let _micStream = null, _micCtx = null, _micRaf = null;

// Spoken punctuation → symbols, then sentence capitalisation. Telugu is left
// untouched (no casing; the command words are English). `preceding` is the text
// right before this content, used to decide the first capital.
function formatDictation(raw, preceding) {
  if (getVoiceLang() === "te-IN") return raw.trim();
  let s = " " + raw.toLowerCase() + " ";
  const RULES = [
    [/\bnew paragraph\b/g, "\n\n"],
    [/\b(?:new|next) line\b/g, "\n"],
    [/\b(?:full stop|period)\b/g, "."],
    [/\bquestion mark\b/g, "?"],
    [/\bexclamation (?:mark|point)\b/g, "!"],
    [/\bcomma\b/g, ","],
    [/\bsemicolon\b/g, ";"],
    [/\bcolon\b/g, ":"],
  ];
  for (const [re, rep] of RULES) s = s.replace(re, rep);
  s = s.replace(/\s+([,.!?;:])/g, "$1");          // no space before punctuation
  s = s.replace(/([,.!?;:])(?=[^\s\n])/g, "$1 "); // one space after
  s = s.replace(/[ \t]{2,}/g, " ").replace(/[ \t]*\n[ \t]*/g, "\n").trim();
  if (!s) return "";
  const pre = preceding || "";
  let cap = pre.trim() === "" || /[.!?]\s*$/.test(pre) || /\n\s*$/.test(pre);
  let out = "";
  for (const ch of s) {
    if (cap && /[a-z]/i.test(ch)) { out += ch.toUpperCase(); cap = false; }
    else { out += ch; if (/[.!?\n]/.test(ch)) cap = true; else if (/\S/.test(ch)) cap = false; }
  }
  return out.replace(/\bi\b/g, "I");   // standalone "i" → "I"
}

// Compose the textarea: head + formatted dictation + live interim + tail,
// keeping the caret right after what's been dictated so far.
function renderVoice() {
  const ta = _voiceTextarea; if (!ta) return;
  const base = formatDictation(_voiceRaw, _voiceHead);
  let mid = base;
  if (_voiceInterim) {
    const sep = (base && !/\s$/.test(base) && !_voiceInterim.startsWith(" ")) ? " " : "";
    mid = base + sep + _voiceInterim;
  }
  ta.value = _voiceHead + mid + _voiceTail;
  const pos = (_voiceHead + mid).length;
  try { ta.setSelectionRange(pos, pos); } catch {}
  updateVoiceWordCount();
}

function setMicInfo(html) {
  const info = document.getElementById("j2cMicInfo");
  if (info) info.innerHTML = html;
}

function startVoice(textarea) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = document.getElementById("j2cMic");

  if (!SR) {
    textarea?.focus();
    setMicInfo(`<b>Use your keyboard mic</b><br>Tap the 🎤 icon on your phone keyboard.`);
    toast("Use your keyboard's mic icon");
    return;
  }

  _voiceTextarea = textarea;
  _voiceRaw      = "";
  _voiceInterim  = "";
  _voiceRestarts = [];

  // Caret-aware insertion: split existing text at the cursor so dictation lands
  // where the user is, not always at the end.
  const val = textarea?.value || "";
  let caret = val.length;
  if (textarea && typeof textarea.selectionStart === "number") caret = textarea.selectionStart;
  _voiceHead = val.slice(0, caret);
  _voiceTail = val.slice(caret);
  if (_voiceHead && !/\s$/.test(_voiceHead)) _voiceHead += " ";

  _composeListening = true;
  btn?.classList.add("listening");
  setMicInfo(`<b style="color:#fb7185 !important">Listening…</b><br>Tap mic again to stop.`);
  textarea?.focus();

  startMeter(btn);
  spawnRecognition(SR);
}

function updateVoiceWordCount() {
  const wcEl = document.getElementById("j2cWc");
  if (!wcEl || !_voiceTextarea) return;
  const w = (_voiceTextarea.value || "").trim().split(/\s+/).filter(Boolean).length;
  wcEl.textContent = `${w} word${w === 1 ? "" : "s"}`;
}

function spawnRecognition(SR) {
  let recognition;
  try {
    recognition = new SR();
  } catch (err) {
    console.warn("Voice start failed:", err);
    toast("Voice not available — use keyboard mic");
    _voiceTextarea?.focus();
    stopVoice();
    return;
  }

  recognition.continuous      = true;
  recognition.interimResults  = true;
  recognition.maxAlternatives = 1;
  recognition.lang            = getVoiceLang();

  recognition.onresult = (event) => {
    let finalT = "", interimT = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const tr = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalT += tr + " ";
      else interimT += tr;
    }
    if (finalT) _voiceRaw += finalT;
    _voiceInterim = interimT;
    renderVoice();
  };

  recognition.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") {
      toast("Mic permission denied");
      stopVoice();
    } else if (e.error !== "no-speech" && e.error !== "aborted" && e.error !== "network") {
      console.warn("Speech error:", e.error);
    }
  };

  recognition.onend = () => {
    recognition.onresult = recognition.onerror = recognition.onend = null;
    if (!_composeListening) return;

    // Commit any half-spoken interim before the gap so no words are lost.
    if (_voiceInterim.trim()) {
      _voiceRaw += _voiceInterim.trim() + " ";
      _voiceInterim = "";
      renderVoice();
    }

    const now = Date.now();
    _voiceRestarts = _voiceRestarts.filter(t => now - t < 10000);
    _voiceRestarts.push(now);
    const throttled = _voiceRestarts.length > 6;
    if (throttled) setMicInfo(`<b style="color:#fbbf24 !important">Reconnecting…</b><br>One moment.`);

    setTimeout(() => {
      if (!_composeListening) return;
      if (throttled) setMicInfo(`<b style="color:#fb7185 !important">Listening…</b><br>Tap mic again to stop.`);
      spawnRecognition(SR);
    }, throttled ? 600 : 40);
  };

  try {
    recognition.start();
    _composeRecognition = recognition;
  } catch (err) {
    console.warn("Voice restart deferred:", err);
    setTimeout(() => { if (_composeListening) spawnRecognition(SR); }, 300);
  }
}

// Live audio-level meter — a second mic stream feeds an analyser; its RMS level
// drives the red glow each frame. Falls back to the CSS pulse if it can't open.
async function startMeter(btn) {
  if (!navigator.mediaDevices?.getUserMedia) return;
  try {
    _micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!_composeListening) { _micStream.getTracks().forEach(t => t.stop()); _micStream = null; return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    _micCtx = new Ctx();
    const src = _micCtx.createMediaStreamSource(_micStream);
    const analyser = _micCtx.createAnalyser();
    analyser.fftSize = 256;
    src.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    btn?.classList.add("metering");
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
      const level = Math.min(1, Math.sqrt(sum / data.length) * 3.2);
      if (btn) {
        const spread = (4 + level * 22).toFixed(1);
        btn.style.boxShadow = `0 0 0 ${spread}px rgba(239,68,68,${(0.30 * (1 - level) + 0.06).toFixed(3)})`;
      }
      _micRaf = requestAnimationFrame(tick);
    };
    tick();
  } catch (err) {
    if (_micStream) { _micStream.getTracks().forEach(t => t.stop()); _micStream = null; }
    btn?.classList.remove("metering");
  }
}

function stopMeter() {
  const btn = document.getElementById("j2cMic");
  if (_micRaf) { cancelAnimationFrame(_micRaf); _micRaf = null; }
  if (_micStream) { _micStream.getTracks().forEach(t => t.stop()); _micStream = null; }
  if (_micCtx) { try { _micCtx.close(); } catch {} _micCtx = null; }
  if (btn) { btn.classList.remove("metering"); btn.style.boxShadow = ""; }
}

function stopVoice() {
  _composeListening = false;
  stopMeter();
  // Flush any trailing interim so nothing is dropped on stop.
  if (_voiceInterim.trim()) { _voiceRaw += _voiceInterim.trim() + " "; _voiceInterim = ""; renderVoice(); }
  try {
    if (_composeRecognition) {
      _composeRecognition.onend = null;
      _composeRecognition.stop();
    }
  } catch {}
  _composeRecognition = null;
  _voiceInterim = "";
  const btn = document.getElementById("j2cMic");
  btn?.classList.remove("listening");
  setMicInfo(`<b>Tap to dictate</b><br>Or use your keyboard's mic icon.`);
}

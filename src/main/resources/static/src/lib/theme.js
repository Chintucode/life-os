// theme.js — Dark / Light / Auto theme manager.
//
// Manual Light/Dark just set the token set. AUTO is time-of-day based (your
// device clock + timezone — no location needed): light through the day, dark
// at night, and a smooth cross-fade across a ~45-min dawn/dusk window where the
// design tokens interpolate between the two palettes, with a subtle warm tint
// as the sun sets. Every in-between state is a real blend of designed colors.
import { getAll, updateSettings } from "./store.js";

const root = document.documentElement;

// Dawn/dusk windows in local-clock minutes-from-midnight.
const DAWN_START = 6 * 60,        DAWN_END = 6 * 60 + 45;   // 06:00 → 06:45 (dark→light)
const DUSK_START = 18 * 60,       DUSK_END = 18 * 60 + 45;  // 18:00 → 18:45 (light→dark)

// Tokens that differ between themes: [lightValue, darkValue].
const TOKENS = {
  "--bg-canvas":      ["#f5f5f7", "#0a0a0a"],
  "--bg-elev-1":      ["#ffffff", "#141414"],
  "--bg-elev-2":      ["#ffffff", "#1c1c1e"],
  "--bg-elev-3":      ["#ececee", "#2c2c2e"],
  "--bg-glass":       ["rgba(245,245,247,0.72)", "rgba(20,20,20,0.6)"],
  "--bg-glass-strong":["rgba(245,245,247,0.88)", "rgba(10,10,10,0.78)"],
  "--line-hairline":  ["rgba(0,0,0,0.07)", "rgba(255,255,255,0.06)"],
  "--line-soft":      ["rgba(0,0,0,0.12)", "rgba(255,255,255,0.10)"],
  "--line-strong":    ["rgba(0,0,0,0.24)", "rgba(255,255,255,0.18)"],
  "--text-primary":   ["#1d1d1f", "#f5f5f7"],
  "--text-secondary": ["#515154", "#a1a1a6"],
  "--text-tertiary":  ["#86868b", "#6e6e73"],
  "--text-quaternary":["#aeaeb2", "#48484a"],
  "--aurora-1":       ["#5856d6", "#c4b5fd"],
  "--aurora-2":       ["#5e5ce6", "#818cf8"],
  "--success":        ["#1f9d55", "#34d399"],
  "--warning":        ["#b45309", "#fbbf24"],
  "--danger":         ["#e0314f", "#fb7185"],
};
const FILL_ALPHAS = ["02","03","04","05","06","07","08","09","10","12","15","18"];
const WARM = [42, 29, 18]; // deep warm brown the dusk backgrounds lean toward

// ── color helpers ────────────────────────────────────────────────────
function parse(c) {
  c = c.trim();
  if (c[0] === "#") {
    const h = c.slice(1);
    const n = h.length === 3 ? h.split("").map(x => x + x).join("") : h;
    return [parseInt(n.slice(0,2),16), parseInt(n.slice(2,4),16), parseInt(n.slice(4,6),16), 1];
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  const p = m[1].split(",").map(s => parseFloat(s));
  return [p[0], p[1], p[2], p[3] == null ? 1 : p[3]];
}
const lerp = (a, b, t) => a + (b - a) * t;
function mix(c1, c2, t) {
  const a = parse(c1), b = parse(c2);
  return `rgba(${Math.round(lerp(a[0],b[0],t))},${Math.round(lerp(a[1],b[1],t))},${Math.round(lerp(a[2],b[2],t))},${+lerp(a[3],b[3],t).toFixed(3)})`;
}
function warmify(rgba, amt) {
  if (amt <= 0) return rgba;
  const a = parse(rgba);
  return `rgba(${Math.round(lerp(a[0],WARM[0],amt))},${Math.round(lerp(a[1],WARM[1],amt))},${Math.round(lerp(a[2],WARM[2],amt))},${a[3]})`;
}

// ── time → darkness (0 light … 1 dark) + warmth ──────────────────────
function nowMinutes(d) { return d.getHours()*60 + d.getMinutes() + d.getSeconds()/60; }
function darknessAt(d) {
  const m = nowMinutes(d);
  if (m < DAWN_START) return 1;
  if (m < DAWN_END)   return 1 - (m - DAWN_START) / (DAWN_END - DAWN_START);
  if (m < DUSK_START) return 0;
  if (m < DUSK_END)   return (m - DUSK_START) / (DUSK_END - DUSK_START);
  return 1;
}
// warmth only during the evening dusk fade (subtle)
function warmthAt(d) {
  const m = nowMinutes(d);
  if (m < DUSK_START || m > DUSK_END) return 0;
  return ((m - DUSK_START) / (DUSK_END - DUSK_START)) * 0.10;
}

// ── apply ─────────────────────────────────────────────────────────────
function metaColor(c) {
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", c);
}
function clearInline() {
  for (const k of Object.keys(TOKENS)) root.style.removeProperty(k);
  for (const a of FILL_ALPHAS) root.style.removeProperty(`--fill-${a}`);
  root.style.removeProperty("color-scheme");
}
function setSolid(mode) {
  clearInline();
  root.dataset.theme = mode;
  root.classList.toggle("dark", mode === "dark");
  metaColor(mode === "light" ? "#f5f5f7" : "#0a0a0a");
}
function applyInterpolated(t, warm) {
  root.dataset.theme = "dark"; // base; inline vars below override everything visible
  const bgKeys = new Set(["--bg-canvas","--bg-elev-1","--bg-elev-2","--bg-elev-3"]);
  for (const [k, [lv, dv]] of Object.entries(TOKENS)) {
    let v = mix(lv, dv, t);
    if (bgKeys.has(k)) v = warmify(v, warm);
    root.style.setProperty(k, v);
  }
  const ch = Math.round(255 * t); // fills go black(light)→white(dark)
  for (const a of FILL_ALPHAS) {
    root.style.setProperty(`--fill-${a}`, `rgba(${ch},${ch},${ch},${parseInt(a,10)/100})`);
  }
  root.style.colorScheme = t > 0.5 ? "dark" : "light";
  root.classList.toggle("dark", t > 0.5);
  metaColor(mix("#f5f5f7", "#0a0a0a", t));
}

let _timer = null;
function clearTick() { if (_timer) { clearInterval(_timer); _timer = null; } }

function tick() {
  const d = new Date();
  const t = darknessAt(d);
  if (t <= 0.001)      setSolid("light");
  else if (t >= 0.999) setSolid("dark");
  else                 applyInterpolated(t, warmthAt(d));
}

export function getThemeSetting() {
  const t = getAll().settings?.theme;
  return ["dark", "light", "auto"].includes(t) ? t : "auto";
}

export function applyTheme(setting = getThemeSetting()) {
  clearTick();
  if (setting === "light" || setting === "dark") { setSolid(setting); return; }
  // auto: compute now, then re-tick every minute (the per-minute step is tiny,
  // so the dusk fade reads as smooth).
  tick();
  _timer = setInterval(tick, 60000);
}

export function setTheme(setting) {
  applyTheme(setting);
  updateSettings({ theme: setting }); // persists + emits lifeos:state
}

export function initTheme() {
  applyTheme();
  // Recompute when the tab regains focus (it may have been hidden across dusk).
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && getThemeSetting() === "auto") tick();
  });
}

/**
 * Lock-Screen Number — render one chosen stat as a 1170×2532 PNG (iPhone
 * Pro lock-screen resolution). User can set it as their phone wallpaper.
 *
 * Six stat options:
 *   - aura      — current Aura avg %
 *   - streak    — longest active habit streak
 *   - kept      — lines kept this month
 *   - saved     — saved this month (₹)
 *   - yes_rate  — % of days that became what you wanted
 *   - days      — consecutive days using Life OS
 */

import { getToken } from "./auth.js";
import { getAll as getAuraHistory } from "./auraHistory.js";
import { getAll as getReflections } from "./reflections.js";
import { lastNDays as linesNDays } from "./lines.js";

const KEY_PREF   = "lifeos_lockscreen_pref";
const KEY_DEVICE = "lifeos_lockscreen_device";
const KEY_STYLE  = "lifeos_lockscreen_style";

export const STAT_OPTIONS = [
  { id: "aura",     label: "Today's Aura",     suffix: "%",   sub: "average" },
  { id: "streak",   label: "Longest streak",   suffix: " days", sub: "habit" },
  { id: "kept",     label: "Lines kept",       suffix: "",    sub: "this month" },
  { id: "saved",    label: "Saved",            prefix: "₹",   sub: "income − spend, this month" },
  { id: "yes_rate", label: "Days that became", suffix: "%",   sub: "what you wanted" },
  { id: "days",     label: "Days using Life OS", suffix: "",  sub: "in a row" },
];

// Native lock-screen resolutions. iPhone = 6.1" Pro class; Android = the
// most common FHD+ 20:9 panel. Both scale cleanly on near neighbours.
export const DEVICE_OPTIONS = [
  { id: "iphone",  label: "iPhone",  w: 1170, h: 2532 },
  { id: "android", label: "Android", w: 1080, h: 2400 },
];

// Two wallpaper palettes. Dark is the signature; light matches iOS/Android
// light-mode lock screens (and stays readable under the white clock? no —
// light style uses dark text, so the OS clock auto-adapts).
const STYLES = {
  dark: {
    bg: "#0a0a0a",
    glow: ["rgba(129,140,248,0.25)", "rgba(129,140,248,0.05)", "rgba(0,0,0,0)"],
    text: "#f5f5f7", label: "#a1a1a6", sub: "#6e6e73",
  },
  light: {
    bg: "#f5f5f7",
    glow: ["rgba(88,86,214,0.18)", "rgba(88,86,214,0.04)", "rgba(245,245,247,0)"],
    text: "#1d1d1f", label: "#515154", sub: "#86868b",
  },
};

export function getPreference() {
  return localStorage.getItem(KEY_PREF) || "aura";
}
export function setPreference(id) {
  localStorage.setItem(KEY_PREF, id);
}
export function getDevice() {
  const id = localStorage.getItem(KEY_DEVICE);
  return DEVICE_OPTIONS.find(d => d.id === id) || DEVICE_OPTIONS[0];
}
export function setDevice(id) {
  localStorage.setItem(KEY_DEVICE, id);
}
export function getStyle() {
  return localStorage.getItem(KEY_STYLE) === "light" ? "light" : "dark";
}
export function setStyle(s) {
  localStorage.setItem(KEY_STYLE, s === "light" ? "light" : "dark");
}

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

export async function computeStat(id) {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 7);

  if (id === "aura") {
    const all = getAuraHistory();
    const todayVal = all[today]?.avg;
    if (todayVal != null) return { value: todayVal, ...findOpt(id) };
    // Fallback: most recent
    const keys = Object.keys(all).sort().reverse();
    return { value: keys[0] ? all[keys[0]].avg : 0, ...findOpt(id) };
  }

  if (id === "streak") {
    const habits = (await api("/habits")) || [];
    const max = Math.max(0, ...habits.map(h => Number(h.currentStreak || 0)));
    return { value: max, ...findOpt(id) };
  }

  if (id === "kept") {
    const days = linesNDays(31);
    let kept = 0;
    days.forEach(d => Object.values(d.log).forEach(v => { if (v === "kept") kept++; }));
    return { value: kept, ...findOpt(id) };
  }

  if (id === "saved") {
    const expenses = (await api("/expenses")) || [];
    const wallet = (await api("/wallet")) || {};
    const monthSpend = expenses
      .filter(e => String(e.date || "").startsWith(monthStart))
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const income = Number(wallet.income || 0);
    const saved = Math.max(0, income - monthSpend);
    return { value: saved, ...findOpt(id) };
  }

  if (id === "yes_rate") {
    const refl = getReflections();
    const arr = Object.values(refl).filter(r => r.evening != null);
    if (!arr.length) return { value: 0, ...findOpt(id) };
    const yes = arr.filter(r => r.evening === 1).length;
    return { value: Math.round((yes / arr.length) * 100), ...findOpt(id) };
  }

  if (id === "days") {
    // Consecutive days with any aura snapshot
    const all = getAuraHistory();
    let streak = 0;
    const d = new Date();
    for (let i = 0; i < 365; i++) {
      const k = new Date(d.getTime() - i * 86400000).toISOString().slice(0, 10);
      if (all[k]) streak++;
      else if (i > 0) break; // missing today is okay, missing yesterday breaks
    }
    return { value: streak, ...findOpt(id) };
  }

  return { value: 0, ...findOpt(id) };
}

function findOpt(id) { return STAT_OPTIONS.find(o => o.id === id) || STAT_OPTIONS[0]; }

/** Renders the lock screen PNG by drawing onto a canvas, returns a Blob. */
export async function renderLockScreen(statId = getPreference(), opts = {}) {
  const stat   = await computeStat(statId);
  const device = opts.device || getDevice();
  const style  = STYLES[opts.style || getStyle()] || STYLES.dark;
  const W = device.w, H = device.h;

  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");

  // Background
  ctx.fillStyle = style.bg;
  ctx.fillRect(0, 0, W, H);

  // Aurora glow behind orb
  const glowGrad = ctx.createRadialGradient(W / 2, H * 0.32, 0, W / 2, H * 0.32, W * 0.51);
  glowGrad.addColorStop(0, style.glow[0]);
  glowGrad.addColorStop(0.6, style.glow[1]);
  glowGrad.addColorStop(1, style.glow[2]);
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, W, H);

  // The orb (radial gradient)
  const orbX = W / 2, orbY = H * 0.32;
  const orbR = Math.round(W * 0.274);
  const orbGrad = ctx.createRadialGradient(
    orbX - orbR * 0.36, orbY - orbR * 0.44, orbR * 0.05,
    orbX, orbY, orbR
  );
  orbGrad.addColorStop(0,    "#c4b5fd");
  orbGrad.addColorStop(0.25, "#818cf8");
  orbGrad.addColorStop(0.55, "#4338ca");
  orbGrad.addColorStop(0.85, "#1e1b4b");
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
  ctx.fillStyle = orbGrad;
  ctx.fill();

  // Inner shadow
  const shadowGrad = ctx.createRadialGradient(
    orbX + orbR * 0.4, orbY + orbR * 0.5, 0,
    orbX, orbY, orbR
  );
  shadowGrad.addColorStop(0,   "rgba(0,0,0,0)");
  shadowGrad.addColorStop(0.7, "rgba(0,0,0,0)");
  shadowGrad.addColorStop(1,   "rgba(0,0,0,0.5)");
  ctx.fillStyle = shadowGrad;
  ctx.fill();

  // Eyebrow ("LIFE OS") — manual letter-spacing for wide canvas support
  ctx.fillStyle = style.label;
  ctx.font = `500 ${Math.round(W * 0.032)}px -apple-system, 'SF Pro Display', Inter, sans-serif`;
  ctx.textAlign = "center";
  const eyebrow = "L I F E   O S";
  ctx.fillText(eyebrow, W / 2, H * 0.61);

  // The number
  const valueStr = (stat.prefix || "") + Number(stat.value).toLocaleString("en-IN") + (stat.suffix || "");
  ctx.fillStyle = style.text;
  // Shrink-to-fit if too wide
  let fontSize = Math.round(W * 0.308);
  while (true) {
    ctx.font = `600 ${fontSize}px -apple-system, 'SF Pro Display', Inter, sans-serif`;
    const w = ctx.measureText(valueStr).width;
    if (w <= W * 0.85 || fontSize <= 120) break;
    fontSize -= 16;
  }
  ctx.fillText(valueStr, W / 2, H * 0.71 + fontSize * 0.35);

  // Label
  ctx.fillStyle = style.label;
  ctx.font = `500 ${Math.round(W * 0.0376)}px -apple-system, 'SF Pro Display', Inter, sans-serif`;
  ctx.fillText(stat.label, W / 2, H * 0.79);
  ctx.fillStyle = style.sub;
  ctx.font = `400 ${Math.round(W * 0.0274)}px -apple-system, 'SF Pro Display', Inter, sans-serif`;
  ctx.fillText(stat.sub, W / 2, H * 0.82);

  return new Promise(resolve => canvas.toBlob(resolve, "image/png", 0.95));
}

export async function downloadLockScreen(statId) {
  const blob = await renderLockScreen(statId);
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `lifeos-${statId || getPreference()}-${getDevice().id}.png`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function shareLockScreen(statId) {
  const blob = await renderLockScreen(statId);
  if (!blob) return;
  if (navigator.share && navigator.canShare?.({ files: [new File([blob], "lock.png", { type: "image/png" })] })) {
    try {
      await navigator.share({
        files: [new File([blob], "lock.png", { type: "image/png" })],
        title: "My Life OS",
      });
      return;
    } catch {}
  }
  // Fall back to download
  await downloadLockScreen(statId);
}

/**
 * Aura history — local daily snapshots.
 *
 * Until the backend has @Scheduled snapshots, we store today's
 * computed scores in localStorage. Every Aura page visit writes
 * to today's slot (overwriting earlier snapshots from the same day).
 *
 * Storage shape:
 *   lifeos_aura_history = {
 *     "2026-04-29": { dis: 87, min: 62, int: 74, avg: 74 },
 *     "2026-04-28": { ... },
 *     ...
 *   }
 *
 * Capped at 365 entries — older days drop off.
 */

import { markDirty } from "./cloudSync.js";

const KEY = "lifeos_aura_history";
const MAX = 365;

function todayISO() { return new Date().toISOString().slice(0, 10); }

function read() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; }
}
function write(obj) {
  try { localStorage.setItem(KEY, JSON.stringify(obj)); markDirty(KEY); } catch { /* quota; ignore */ }
}

export function snapshot({ dis = 0, min = 0, int: intent = 0 } = {}) {
  const all = read();
  const avg = Math.round((Number(dis) + Number(min) + Number(intent)) / 3);
  all[todayISO()] = { dis: Number(dis), min: Number(min), int: Number(intent), avg };

  // Trim if oversized
  const keys = Object.keys(all).sort(); // ascending by date
  if (keys.length > MAX) {
    const drop = keys.slice(0, keys.length - MAX);
    drop.forEach(k => delete all[k]);
  }
  write(all);
  return all[todayISO()];
}

export function getAll() { return read(); }

/** Returns array of last N days, oldest→newest, with `null` for missing days. */
export function lastNDays(n = 30) {
  const all = read();
  const out = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    out.push({ date: key, ...(all[key] || { dis: null, min: null, int: null, avg: null }) });
  }
  return out;
}

/** Day with highest avg in the window. Returns { date, avg } or null. */
export function bestDay(n = 30) {
  const days = lastNDays(n).filter(d => d.avg != null);
  if (!days.length) return null;
  return days.reduce((best, d) => (d.avg > best.avg ? d : best), days[0]);
}

/** Number of days with snapshots in the window. */
export function daysTracked(n = 30) {
  return lastNDays(n).filter(d => d.avg != null).length;
}

export function clearHistory() { write({}); }

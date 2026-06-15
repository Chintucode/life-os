/**
 * Lines — daily constraints. The anti-goal feature.
 *
 * A line is a thing you don't cross. Examples:
 *   - "No phone in bed"
 *   - "No food delivery this week"
 *   - "No social media before noon"
 *
 * Stored shape:
 *   lifeos_lines = {
 *     definitions: [
 *       { id: "ln_xxx", text: "No phone in bed", createdAt: "...", archived: false },
 *       ...
 *     ],
 *     log: {
 *       "2026-04-29": { "ln_xxx": "kept", "ln_yyy": "broke" },   // missing = unanswered
 *       ...
 *     }
 *   }
 */

import { markDirty } from "./cloudSync.js";

const KEY = "lifeos_lines";

function read() {
  try {
    const obj = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { definitions: obj.definitions || [], log: obj.log || {} };
  } catch { return { definitions: [], log: {} }; }
}
function write(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); markDirty(KEY); } catch {}
}
function todayISO() { return new Date().toISOString().slice(0, 10); }
function uid() { return "ln_" + Math.random().toString(36).slice(2, 10); }

export function getDefinitions(includeArchived = false) {
  const { definitions } = read();
  return includeArchived ? definitions : definitions.filter(d => !d.archived);
}

export function addLine(text) {
  const t = String(text || "").trim();
  if (!t) return null;
  const state = read();
  const ln = { id: uid(), text: t, createdAt: new Date().toISOString(), archived: false };
  state.definitions.push(ln);
  write(state);
  return ln;
}

export function archiveLine(id) {
  const state = read();
  const def = state.definitions.find(d => d.id === id);
  if (def) { def.archived = true; write(state); }
}

export function deleteLine(id) {
  const state = read();
  state.definitions = state.definitions.filter(d => d.id !== id);
  // Keep historical log entries — they're still meaningful even if the line was deleted
  write(state);
}

export function setStatus(id, status) {
  // status: "kept" | "broke" | null (to clear)
  const state = read();
  const today = todayISO();
  if (!state.log[today]) state.log[today] = {};
  if (status == null) delete state.log[today][id];
  else state.log[today][id] = status;
  write(state);
  return state.log[today][id] || null;
}

export function getTodayStatus() {
  const state = read();
  return state.log[todayISO()] || {};
}

/** Last N days, oldest→newest, with per-line status. */
export function lastNDays(n = 30) {
  const state = read();
  const out = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    out.push({ date: key, log: state.log[key] || {} });
  }
  return out;
}

/** Returns current "kept" streak for a line (consecutive days kept, ending today
 *  or yesterday — yesterday counts so missing today's check-in doesn't reset). */
export function streakOf(id) {
  const state = read();
  let streak = 0;
  const today = new Date();
  for (let i = 0; i < 365; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const status = state.log[key]?.[id];
    // Today: any status counts toward streak (kept) or breaks it (broke)
    // Earlier days: same logic
    if (i === 0 && status == null) continue; // no answer today yet — keep checking yesterday
    if (status === "kept") streak++;
    else break;
  }
  return streak;
}

/** Summary stats across all lines. */
export function summary(n = 30) {
  const days = lastNDays(n);
  const defs = getDefinitions();
  if (!defs.length) return { keptRate: 0, brokeCount: 0, daysTracked: 0 };

  let keptCount = 0, brokeCount = 0, total = 0;
  let daysWithAnyAnswer = 0;
  for (const d of days) {
    const answers = Object.keys(d.log);
    if (answers.length) daysWithAnyAnswer++;
    for (const id of Object.keys(d.log)) {
      total++;
      if (d.log[id] === "kept") keptCount++;
      else if (d.log[id] === "broke") brokeCount++;
    }
  }
  return {
    keptRate: total ? Math.round((keptCount / total) * 100) : 0,
    brokeCount,
    daysTracked: daysWithAnyAnswer,
  };
}

export function getAll() { return read(); }

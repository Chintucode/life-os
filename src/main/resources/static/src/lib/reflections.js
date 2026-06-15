/**
 * Reflections — the daily ritual.
 *
 * Storage shape:
 *   lifeos_reflections = {
 *     "2026-04-29": {
 *       morning: "Be patient with the codebase",  // user's intention
 *       morning_at: "2026-04-29T07:14:23Z",
 *       evening: 1,                                 // 1 (yes) | 0 (no) | null
 *       evening_at: "2026-04-29T21:08:11Z",
 *       note: "Wrote 200 words. Slept on time."   // optional journal extension
 *     },
 *     ...
 *   }
 *
 * Settings stored separately:
 *   lifeos_reflections_settings = {
 *     morningHour: 7, morningMinute: 0,
 *     eveningHour: 21, eveningMinute: 0,
 *     notificationsEnabled: false
 *   }
 */

import { markDirty } from "./cloudSync.js";

const KEY      = "lifeos_reflections";
const KEY_SETT = "lifeos_reflections_settings";

const DEFAULT_SETTINGS = {
  morningHour: 7,  morningMinute: 0,
  eveningHour: 21, eveningMinute: 0,
  notificationsEnabled: false,
};

function todayISO() { return new Date().toISOString().slice(0, 10); }
function readAll()  { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } }
function writeAll(o){ try { localStorage.setItem(KEY, JSON.stringify(o)); markDirty(KEY); } catch {} }

export function getSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY_SETT) || "{}");
    return { ...DEFAULT_SETTINGS, ...s };
  } catch { return { ...DEFAULT_SETTINGS }; }
}
export function setSettings(patch) {
  const next = { ...getSettings(), ...patch };
  localStorage.setItem(KEY_SETT, JSON.stringify(next));
  return next;
}

export function getToday() {
  return readAll()[todayISO()] || null;
}

export function setMorning(intention) {
  const all = readAll();
  const today = todayISO();
  all[today] = {
    ...(all[today] || {}),
    morning: String(intention || "").trim(),
    morning_at: new Date().toISOString(),
  };
  writeAll(all);
  return all[today];
}

export function setEvening(yesOrNo, note = "") {
  const all = readAll();
  const today = todayISO();
  all[today] = {
    ...(all[today] || {}),
    evening: yesOrNo ? 1 : 0,
    evening_at: new Date().toISOString(),
    note: String(note || "").trim() || (all[today]?.note || ""),
  };
  writeAll(all);
  return all[today];
}

export function setNote(note) {
  const all = readAll();
  const today = todayISO();
  all[today] = { ...(all[today] || {}), note: String(note || "").trim() };
  writeAll(all);
  return all[today];
}

/** Last N days, oldest→newest, with null for missing. */
export function lastNDays(n = 30) {
  const all = readAll();
  const out = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    out.push({ date: key, ...(all[key] || { morning: null, evening: null, note: "" }) });
  }
  return out;
}

export function getAll() { return readAll(); }

/** Stats over a window. */
export function stats(n = 30) {
  const days = lastNDays(n);
  const withIntention = days.filter(d => d.morning);
  const withVerdict   = days.filter(d => d.evening != null);
  const yesDays       = withVerdict.filter(d => d.evening === 1);
  return {
    intentionRate: days.length ? Math.round((withIntention.length / days.length) * 100) : 0,
    yesRate:       withVerdict.length ? Math.round((yesDays.length / withVerdict.length) * 100) : 0,
    daysAnswered:  withIntention.length,
    yesCount:      yesDays.length,
    noCount:       withVerdict.length - yesDays.length,
  };
}

// ── Notifications ─────────────────────────────────────────────────────────

export async function ensureNotificationPermission() {
  if (!("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied")  return "denied";
  return await Notification.requestPermission();
}

/**
 * Schedules a check that fires at the configured morning/evening times.
 * Uses an interval that wakes every 60 seconds — cheap, doesn't drain battery.
 * If the app is closed, the OS won't fire notifications (web limitation), but
 * when the user reopens, missed prompts surface as in-page banners on Today.
 */
let _interval = null;
export function startScheduler() {
  if (_interval) clearInterval(_interval);

  let lastFiredKey = ""; // "morning-2026-04-29" / "evening-2026-04-29"

  const tick = () => {
    const settings = getSettings();
    if (!settings.notificationsEnabled) return;

    const now = new Date();
    const today = todayISO();
    const todayState = readAll()[today] || {};

    // Morning fire
    if (
      now.getHours() === settings.morningHour &&
      now.getMinutes() === settings.morningMinute &&
      !todayState.morning &&
      lastFiredKey !== `morning-${today}`
    ) {
      lastFiredKey = `morning-${today}`;
      fire("Good morning.", "What's one thing you want today to be?");
    }

    // Evening fire
    if (
      now.getHours() === settings.eveningHour &&
      now.getMinutes() === settings.eveningMinute &&
      todayState.morning &&
      todayState.evening == null &&
      lastFiredKey !== `evening-${today}`
    ) {
      lastFiredKey = `evening-${today}`;
      fire("Did today become that?", todayState.morning);
    }
  };

  _interval = setInterval(tick, 60_000);
  tick(); // immediate
}

function fire(title, body) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const n = new Notification(title, { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: "lifeos-reflection" });
    n.onclick = () => {
      window.focus();
      location.hash = "#/reflections";
      n.close();
    };
  } catch {}
}

/** Returns "morning" | "evening" | null if a prompt is currently due. */
export function pendingPrompt() {
  const settings = getSettings();
  const now = new Date();
  const today = readAll()[todayISO()] || {};
  const pastMorning = now.getHours() > settings.morningHour ||
    (now.getHours() === settings.morningHour && now.getMinutes() >= settings.morningMinute);
  const pastEvening = now.getHours() > settings.eveningHour ||
    (now.getHours() === settings.eveningHour && now.getMinutes() >= settings.eveningMinute);

  if (pastMorning && !today.morning) return "morning";
  if (pastEvening && today.morning && today.evening == null) return "evening";
  return null;
}

import { getToken } from "./auth.js";
import { uid } from "./ids.js";
import { readJson, writeJson } from "./storage.js";

const API_BASE = "/api";

const deepClone = globalThis.structuredClone
  ? (x) => structuredClone(x)
  : (x) => JSON.parse(JSON.stringify(x));

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function normalizeToken(raw) {
  if (!raw) return "";
  let token = String(raw);

  try {
    if (token.trim().startsWith("{")) {
      const parsed = JSON.parse(token);
      if (parsed?.token) token = String(parsed.token);
    }
  } catch {
    // ignore
  }

  token = token.replace(/^"|"$/g, "").replace(/^Bearer\s+/i, "");
  return token.trim();
}

function getAuthToken() {
  return normalizeToken(getToken());
}

const DEFAULTS = {
  habits: [],
  expenses: [
    { id: uid("exp"), title: "Swiggy", amount: 420, currency: "₹", date: todayISO(), category: "Food" },
  ],
  journal: [
    {
      id: uid("jrnl"),
      title: "The Architecture of Silence",
      body:
        "I've been reflecting on how the digital interfaces I build must reflect this same stillness.\n\nA high-density UI shouldn't feel cluttered; it should feel architectural.",
      createdAt: Date.now(),
    },
  ],
  wishlist: [
    { id: uid("wish"), title: "MacBook Pro", amount: 349900, currency: "₹", tag: "Tech", priority: "Maybe" },
    { id: uid("wish"), title: "Herman Miller Embody", amount: 145000, currency: "₹", tag: "Design", priority: "Must Have" },
  ],
  bookmarks: [
    { id: uid("bm"), title: "Minimalist Interface Patterns", url: "https://example.com", tag: "Design", createdAt: Date.now() },
  ],
  aura: {
    range: "week",
    score: 74,
    vibe: "Disciplined Ghost",
    brief: "Structural integrity in routines despite mid-week disruption. Diet is the only variable breaking pattern.",
  },
  settings: {
    profileName: "Architect",
    email: "you@lifeos.local",
    theme: "auto",
  },
};

export function getAll() {
  return {
    habits: readJson("habits", DEFAULTS.habits),
    expenses: readJson("expenses", DEFAULTS.expenses),
    journal: readJson("journal", DEFAULTS.journal),
    wishlist: readJson("wishlist", DEFAULTS.wishlist),
    bookmarks: readJson("bookmarks", DEFAULTS.bookmarks),
    aura: readJson("aura", DEFAULTS.aura),
    settings: readJson("settings", DEFAULTS.settings),
  };
}

// ✨ FIX: Added 'silent' option to stop the violent page redraw!
function emitChange(opts = {}) {
  if (opts.silent === true) return; // 🤫 Shhh! Don't trigger main.js

  const delayMs = opts.emitDelayMs ?? 0;
  if (delayMs > 0) {
    window.setTimeout(() => window.dispatchEvent(new Event("lifeos:state")), delayMs);
    return;
  }
  window.dispatchEvent(new Event("lifeos:state"));
}

function setAll(next, opts = {}) {
  writeJson("habits", next.habits);
  writeJson("expenses", next.expenses);
  writeJson("journal", next.journal);
  writeJson("wishlist", next.wishlist);
  writeJson("bookmarks", next.bookmarks);
  writeJson("aura", next.aura);
  writeJson("settings", next.settings);

  // ✨ FIX: Pass the options down to emitChange
  emitChange(opts);
}

export function update(mutator, opts = {}) {
  const cur = getAll();
  const next = mutator(deepClone(cur)) ?? cur;
  setAll(next, opts);
  return next;
}

export function resetData() {
  setAll(deepClone(DEFAULTS));
}

// --- DATABASE HABITS ---

let fetchHabitsInFlight = null;
let ensuredHabitsForToken = null;

export function fetchHabits() {
  const token = getAuthToken();
  if (!token) return Promise.resolve(false);

  if (fetchHabitsInFlight) return fetchHabitsInFlight;

  fetchHabitsInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE}/habits`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) return false;
        throw new Error(`fetchHabits failed (${res.status})`);
      }

      const realHabits = await res.json();
      update((s) => {
        s.habits = Array.isArray(realHabits) ? realHabits : [];
        return s;
      });

      return true;
    } catch (err) {
      console.error("Failed to fetch habits", err);
      return false;
    } finally {
      fetchHabitsInFlight = null;
    }
  })();

  return fetchHabitsInFlight;
}

export async function ensureHabitsLoaded() {
  const token = getAuthToken();
  if (!token) return false;

  if (ensuredHabitsForToken === token) return true;

  const ok = await fetchHabits();
  if (ok) ensuredHabitsForToken = token;
  return ok;
}

export function isHabitDoneToday(habit) {
  return habit.completedToday === true;
}

export async function addHabit(name, targetPerWeek = 7, emoji = "🎯") {
  const token = getAuthToken();
  if (!token) return null;

  try {
    const res = await fetch(`${API_BASE}/habits`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name, targetPerWeek, emoji }),
    });

    if (!res.ok) throw new Error(`addHabit failed (${res.status})`);

    const savedHabit = await res.json();
    update((s) => {
      s.habits.unshift(savedHabit);
      return s;
    });

    return savedHabit;
  } catch (err) {
    console.error("Failed to add habit", err);
    return null;
  }
}

export async function deleteHabit(habitId) {
  const token = getAuthToken();
  if (!token) return false;

  const cur = getAll();
  const idx = cur.habits.findIndex((h) => h.id == habitId);
  if (idx < 0) return false;
  const snapshot = cur.habits[idx];

  update((s) => {
    s.habits = s.habits.filter((h) => h.id != habitId);
    return s;
  });

  try {
    const res = await fetch(`${API_BASE}/habits/${habitId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`deleteHabit failed (${res.status})`);
    return true;
  } catch (err) {
    console.error("Failed to delete habit", err);
    update((s) => {
      if (!s.habits.some((h) => h.id == habitId)) {
        s.habits.splice(Math.min(idx, s.habits.length), 0, snapshot);
      }
      return s;
    });
    return false;
  }
}

export function softDeleteHabit(habitId, undoToastCallback) {
  const currentState = getAll();
  const habitToHide = currentState.habits.find((h) => h.id == habitId);
  if (!habitToHide) return;

  update((s) => {
    s.habits = s.habits.filter((h) => h.id != habitId);
    return s;
  });

  undoToastCallback({
    message: `Deleted "${habitToHide.name}"`,
    undo: () => {
      update((s) => {
        s.habits.unshift(habitToHide);
        return s;
      });
    },
    confirm: async () => {
      const token = getAuthToken();
      if (!token) return;
      try {
        await fetch(`${API_BASE}/habits/${habitId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (err) {
        console.error("Failed to confirm deleteHabit", err);
      }
    },
  });
}

// ✨ FIX: Added 'opts = { silent: true }' to perfectly disable the flicker
export async function toggleHabitToday(habitId, day = todayISO(), opts = { silent: true }) {
  const token = getAuthToken();
  if (!token) return null;

  const curState = getAll();
  const habit = curState.habits.find((h) => h.id == habitId);
  if (!habit) return null;

  const prevDone = habit.completedToday === true;
  const willBeDone = !prevDone;

  update(
    (s) => {
      const h = s.habits.find((x) => x.id == habitId);
      if (h) h.completedToday = willBeDone;
      return s;
    },
    opts
  );

  const dayIndex = new Date().getDay();

  try {
    const res = await fetch(
      `${API_BASE}/habits/${habitId}/toggleDay?dayIndex=${dayIndex}&isDone=${willBeDone}`,
      {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (!res.ok) throw new Error(`toggleHabitToday failed (${res.status})`);

    const updatedHabit = await res.json();

    update((s) => {
      const h = s.habits.find((x) => x.id == habitId);
      if (h) Object.assign(h, updatedHabit);
      return s;
    }, opts);

    return updatedHabit;
  } catch (err) {
    console.error("Failed to toggle habit", err);
    update((s) => {
      const h = s.habits.find((x) => x.id == habitId);
      if (h) h.completedToday = prevDone;
      return s;
    }, opts);
    return null;
  }
}

export function addExpense({ title, amount, currency = "₹", category = "General", date = todayISO() }) {
  return update((s) => {
    s.expenses.unshift({ id: uid("exp"), title, amount, currency, category, date });
    return s;
  });
}

export function deleteExpense(expenseId) {
  return update((s) => {
    s.expenses = s.expenses.filter((e) => e.id !== expenseId);
    return s;
  });
}

export function addBookmark({ title, url, tag = "General" }) {
  return update((s) => {
    s.bookmarks.unshift({ id: uid("bm"), title, url, tag, createdAt: Date.now() });
    return s;
  });
}

export function deleteBookmark(bookmarkId) {
  return update((s) => {
    s.bookmarks = s.bookmarks.filter((b) => b.id !== bookmarkId);
    return s;
  });
}

export function addWishlistItem({ title, amount, currency = "₹", tag = "General", priority = "Maybe" }) {
  return update((s) => {
    s.wishlist.unshift({ id: uid("wish"), title, amount, currency, tag, priority });
    return s;
  });
}

export function deleteWishlistItem(itemId) {
  return update((s) => {
    s.wishlist = s.wishlist.filter((w) => w.id !== itemId);
    return s;
  });
}

export function addJournalEntry({ title, body }) {
  return update((s) => {
    s.journal.unshift({ id: uid("jrnl"), title, body, createdAt: Date.now() });
    return s;
  });
}

export function deleteJournalEntry(entryId) {
  return update((s) => {
    s.journal = s.journal.filter((j) => j.id !== entryId);
    return s;
  });
}

export function updateJournalEntry(entryId, patch) {
  return update((s) => {
    const j = s.journal.find((x) => x.id === entryId);
    if (!j) return s;
    Object.assign(j, patch);
    return s;
  });
}

export function setAura(nextAura) {
  return update((s) => {
    s.aura = { ...s.aura, ...nextAura };
    return s;
  });
}

export function updateSettings(patch) {
  return update((s) => {
    s.settings = { ...s.settings, ...patch };
    return s;
  });
}
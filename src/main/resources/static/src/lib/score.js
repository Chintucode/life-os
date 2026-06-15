// score.js — ONE source of truth for the Aura score formulas.
// Used by dashboard.js (Today card) and aura.js (full page) so the two
// surfaces can never disagree again.
//
// Important: `weeklyHistory` is indexed by JS getDay() — Sunday=0 … Saturday=6
// (that's how HabitController writes it). Never read it with a Monday-start
// index; that bug had Today/Aura showing the wrong day's completions.

export function todayCompletion(habits) {
  const arr = habits || [];
  const today = new Date().getDay(); // Sun=0 … Sat=6 — matches weeklyHistory
  const done = arr.filter(h => (h.weeklyHistory || "")[today] === "1").length;
  return { done, total: arr.length, pct: Math.round((done / Math.max(1, arr.length)) * 100) };
}

// Discipline — 70% today's completion, 30% streak health.
export function disciplineScore(habits) {
  const arr = habits || [];
  if (!arr.length) return 0;
  const { pct } = todayCompletion(arr);
  const avgStreak = arr.reduce((s, h) => s + Number(h.currentStreak || 0), 0) / arr.length;
  return Math.min(100, Math.round(pct * 0.7 + Math.min(100, avgStreak * 4) * 0.3));
}

// Mindfulness — journaling rate over a window (default: the last 7 days).
// ~6 entries a week saturates it.
export function mindfulnessScore(journals, days = 7) {
  const cutoff = Date.now() - days * 86400000;
  const n = (journals || []).filter(j =>
    new Date(j.entry_date || j.entryDate || j.date || 0).getTime() >= cutoff).length;
  return Math.min(100, Math.round((n / Math.max(1, days)) * 120));
}

// Intent — financial restraint (matches the AI prompt's definition).
// Month-to-date spend vs month-to-date budget:
//   0 spend → 100 · exactly on budget → 60 · 2× budget → 0 · no budget → neutral 50.
export function intentScore(expenses, wallet) {
  const budget = Number(wallet?.budget || 0);
  if (budget <= 0) return 50;
  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const budgetToDate = budget * (now.getDate() / daysInMonth);
  if (budgetToDate <= 0) return 50;
  const spent = (expenses || [])
    .filter(e => String(e.date || "").startsWith(monthPrefix))
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const used = spent / budgetToDate;
  return used <= 1
    ? Math.round(100 - used * 40)
    : Math.max(0, Math.round(60 - (used - 1) * 60));
}

// True daily budget — months are not all 30 days.
export function dailyBudgetOf(wallet) {
  const monthly = Number(wallet?.budget || 0);
  if (monthly <= 0) return 0;
  const now = new Date();
  return monthly / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
}

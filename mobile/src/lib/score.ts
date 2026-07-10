/**
 * score.ts — 1:1 TypeScript port of the web's src/lib/score.js.
 * ONE source of truth for the Aura formulas — keep in sync with the web file.
 * `weeklyHistory` is indexed by JS getDay(): Sunday=0 … Saturday=6.
 */
import type { Habit, Expense, Wallet, JournalEntry } from "@/api/types";

export function todayCompletion(habits?: Habit[] | null) {
  const arr = habits || [];
  const today = new Date().getDay(); // Sun=0 … Sat=6 — matches weeklyHistory
  const done = arr.filter(h => (h.weeklyHistory || "")[today] === "1").length;
  return { done, total: arr.length, pct: Math.round((done / Math.max(1, arr.length)) * 100) };
}

// Discipline — 70% today's completion, 30% streak health.
export function disciplineScore(habits?: Habit[] | null) {
  const arr = habits || [];
  if (!arr.length) return 0;
  const { pct } = todayCompletion(arr);
  const avgStreak = arr.reduce((s, h) => s + Number(h.currentStreak || 0), 0) / arr.length;
  return Math.min(100, Math.round(pct * 0.7 + Math.min(100, avgStreak * 4) * 0.3));
}

// Mindfulness — journaling rate over the last `days` days (~6/week saturates).
export function mindfulnessScore(journals?: JournalEntry[] | null, days = 7) {
  const cutoff = Date.now() - days * 86400000;
  const n = (journals || []).filter(j =>
    new Date(j.entry_date || j.entryDate || j.date || 0).getTime() >= cutoff).length;
  return Math.min(100, Math.round((n / Math.max(1, days)) * 120));
}

// Intent — month-to-date spend vs month-to-date budget.
// 0 spend → 100 · on budget → 60 · 2× budget → 0 · no budget → neutral 50.
export function intentScore(expenses?: Expense[] | null, wallet?: Wallet | null) {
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
export function dailyBudgetOf(wallet?: Wallet | null) {
  const monthly = Number(wallet?.budget || 0);
  if (monthly <= 0) return 0;
  const now = new Date();
  return monthly / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
}

export function vibeOf(avg: number) {
  return avg >= 80 ? "Radiant." : avg >= 65 ? "Focused." : avg >= 45 ? "Steady." : avg >= 25 ? "Drifting." : "Quiet.";
}

export function briefOf(avg: number) {
  return avg >= 80 ? "Discipline up, distractions down. A great day."
    : avg >= 65 ? "Focused. The shape of a productive day."
    : avg >= 45 ? "Holding steady. Small wins compound."
    : avg >= 25 ? "Reset gently. One small win starts the climb."
    : "Begin. The system is ready when you are.";
}

export function todayKey() { return new Date().toISOString().slice(0, 10); }
export function fmtINR(n: number) { return "₹" + Math.round(Number(n || 0)).toLocaleString("en-IN"); }

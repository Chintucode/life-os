/** Shapes as returned by the Spring Boot API (typed against current JSON). */

export interface Habit {
  id: number;
  name: string;
  emoji?: string;
  weeklyHistory?: string;    // "0100110" indexed by JS getDay(): Sun=0…Sat=6
  currentStreak?: number;
  [k: string]: unknown;
}

export interface HabitStreaks {
  showUpStreak?: number;
  [k: string]: unknown;
}

export interface Expense {
  id: number;
  title: string;
  amount: number;
  category?: string;
  date?: string;             // "YYYY-MM-DD…"
}

export interface Wallet {
  income?: number;
  budget?: number;
  savings?: number;
  categories?: unknown[];
  debts?: Debt[];
}

export interface Debt {
  id: string;
  label?: string;
  lender?: string;
  type?: "Payable" | "Receivable";
  principal?: number;
  remaining?: number;
  emi?: number;
  targetDate?: string;
}

export interface JournalEntry {
  id: number;
  title?: string;
  body?: string;
  mood?: number;             // 1–5
  entry_date?: string;
  entryDate?: string;
  date?: string;
}

export const CATEGORY_LABEL: Record<string, string> = {
  food: "Food", transport: "Transport", housing: "Housing", clothes: "Clothing",
  electronics: "Electronics", health: "Health", savings: "Savings", random: "Other",
};

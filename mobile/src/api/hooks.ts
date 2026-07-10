/**
 * TanStack Query hooks over the Life OS API — with optimistic habit ticks
 * so the daily loop never feels blocked.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { api } from "./client";
import type { Habit, HabitStreaks, Expense, Wallet, JournalEntry } from "./types";
import { todayKey } from "@/lib/score";

export const qk = {
  habits: ["habits"] as const,
  streaks: ["habits", "streaks"] as const,
  expenses: ["expenses"] as const,
  wallet: ["wallet"] as const,
  journals: ["journals"] as const,
};

export function useHabits()   { return useQuery({ queryKey: qk.habits,   queryFn: () => api<Habit[]>("/habits") }); }
export function useStreaks()  { return useQuery({ queryKey: qk.streaks,  queryFn: () => api<HabitStreaks>("/habits/streaks") }); }
export function useExpenses() { return useQuery({ queryKey: qk.expenses, queryFn: () => api<Expense[]>("/expenses") }); }
export function useWallet()   { return useQuery({ queryKey: qk.wallet,   queryFn: () => api<Wallet>("/wallet") }); }
export function useJournals() { return useQuery({ queryKey: qk.journals, queryFn: () => api<JournalEntry[]>("/journals") }); }

/** Optimistic habit toggle — flips weeklyHistory[today] locally first. */
export function useToggleHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isDone }: { id: number; isDone: boolean }) => {
      const dayIndex = new Date().getDay();
      return api(`/habits/${id}/toggleDay?dayIndex=${dayIndex}&isDone=${isDone}`, "PUT");
    },
    onMutate: async ({ id, isDone }) => {
      await qc.cancelQueries({ queryKey: qk.habits });
      const prev = qc.getQueryData<Habit[]>(qk.habits);
      const day = new Date().getDay();
      qc.setQueryData<Habit[]>(qk.habits, (old) =>
        (old || []).map(h => {
          if (h.id !== id) return h;
          const hist = (h.weeklyHistory || "0000000").split("");
          hist[day] = isDone ? "1" : "0";
          return { ...h, weeklyHistory: hist.join("") };
        }),
      );
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.habits, ctx.prev);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.habits });
      qc.invalidateQueries({ queryKey: qk.streaks });
    },
  });
}

export function useAddHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (h: { name: string; emoji?: string }) => api("/habits", "POST", h),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.habits }),
  });
}

export function useDeleteHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api(`/habits/${id}`, "DELETE"),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.habits }),
  });
}

export function useAddExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (e: { title: string; amount: number; category: string }) =>
      api("/expenses", "POST", { ...e, date: todayKey() }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.expenses });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
  });
}

export function useDeleteExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api(`/expenses/${id}`, "DELETE"),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.expenses }),
  });
}

export function useSaveWallet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (w: Wallet) => api("/wallet", "POST", w),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.wallet });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
  });
}

export function useAddJournal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (j: { title: string; body: string; mood?: number }) =>
      api("/journals", "POST", { ...j, entry_date: todayKey() }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.journals });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
  });
}

export function useDeleteJournal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api(`/journals/${id}`, "DELETE"),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.journals }),
  });
}

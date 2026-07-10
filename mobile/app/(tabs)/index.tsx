/**
 * Today — the hero screen. Greeting, breathing aura orb, three scores,
 * habit quick-ticks, wallet-today card. CRED-style: one screen, one story.
 */
import React, { useMemo } from "react";
import { View, Text, ScrollView, RefreshControl, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useHabits, useExpenses, useWallet, useJournals, useStreaks, useToggleHabit } from "@/api/hooks";
import {
  todayCompletion, disciplineScore, mindfulnessScore, intentScore,
  dailyBudgetOf, vibeOf, briefOf, todayKey, fmtINR,
} from "@/lib/score";
import { Card, PressableCard, Label } from "@/components/UI";
import { Orb } from "@/components/Orb";
import { Ticker } from "@/components/Ticker";
import { colors, radius, spacing, type, pagePad } from "@/theme/tokens";

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Late night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 21) return "Good evening";
  return "Good night";
}

export default function TodayScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const habitsQ = useHabits();
  const expensesQ = useExpenses();
  const walletQ = useWallet();
  const journalsQ = useJournals();
  const streaksQ = useStreaks();
  const toggle = useToggleHabit();

  const habits = habitsQ.data || [];
  const expenses = expensesQ.data || [];
  const wallet = walletQ.data || {};
  const journals = journalsQ.data || [];

  const hasAnyData = habits.length + expenses.length + journals.length > 0;
  const { done, total } = todayCompletion(habits);
  const dis = disciplineScore(habits);
  const min = mindfulnessScore(journals);
  const isc = intentScore(expenses, wallet);
  const avg = hasAnyData ? (dis + min + isc) / 3 : 0;

  const spentToday = useMemo(() => expenses
    .filter(e => String(e.date || "").startsWith(todayKey()))
    .reduce((s, e) => s + Number(e.amount || 0), 0), [expenses]);
  const dailyBudget = dailyBudgetOf(wallet);
  const streak = Number(streaksQ.data?.showUpStreak || 0);
  const dayIdx = new Date().getDay();

  const refreshing = habitsQ.isRefetching || expensesQ.isRefetching;
  const onRefresh = () => qc.invalidateQueries();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ padding: pagePad, paddingBottom: spacing(10) }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        {/* Hero */}
        <Label>{new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" })}</Label>
        <Text style={[type.display, { marginTop: spacing(2) }]}>{greeting()}.</Text>
        <Text style={[type.body, { marginTop: 6 }]}>
          {streak > 0 ? `${streak}-day streak · ` : ""}
          {total > 0 ? `${done} of ${total} habits done` : "A blank canvas. What will you do today?"}
          {dailyBudget > 0 ? ` · ${fmtINR(Math.max(0, dailyBudget - spentToday))} left today` : ""}
        </Text>

        {/* Aura */}
        <View style={{ alignItems: "center", marginTop: spacing(4) }}>
          <Orb avg={avg} size={150} />
          <Text style={[type.h1, { marginTop: spacing(1) }]}>
            {hasAnyData ? vibeOf(avg) : "Ready."}
          </Text>
          <Text style={[type.body, { marginTop: 4, textAlign: "center" }]}>
            {hasAnyData ? briefOf(avg) : "Tick your first habit and the orb wakes up."}
          </Text>
          <View style={{ flexDirection: "row", gap: spacing(8), marginTop: spacing(5) }}>
            {[
              { label: "Discipline", v: dis },
              { label: "Mindfulness", v: min },
              { label: "Intent", v: isc },
            ].map(m => (
              <View key={m.label} style={{ alignItems: "center" }}>
                {hasAnyData
                  ? <Ticker value={m.v} style={type.num} format={v => `${Math.round(v)}%`} />
                  : <Text style={type.num}>—</Text>}
                <Label style={{ marginTop: 4, fontSize: 10 }}>{m.label}</Label>
              </View>
            ))}
          </View>
        </View>

        {/* Habit quick-ticks */}
        <View style={{ marginTop: spacing(8) }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: spacing(3) }}>
            <Text style={type.h2}>Habits</Text>
            <Text onPress={() => router.push("/habits")} style={[type.meta, { color: colors.accent }]}>All →</Text>
          </View>
          {habits.length === 0 ? (
            <PressableCard onPress={() => router.push("/habits")}>
              <Text style={type.h2}>No habits yet</Text>
              <Text style={[type.body, { marginTop: 4 }]}>One small thing, every day. Add your first →</Text>
            </PressableCard>
          ) : (
            <View style={{ gap: spacing(2) }}>
              {habits.slice(0, 5).map(h => {
                const isDone = (h.weeklyHistory || "")[dayIdx] === "1";
                return (
                  <Pressable
                    key={h.id}
                    onPress={() => toggle.mutate({ id: h.id, isDone: !isDone })}
                    style={{
                      flexDirection: "row", alignItems: "center", gap: spacing(3),
                      backgroundColor: isDone ? "rgba(61,220,151,0.08)" : colors.surface1,
                      borderWidth: 1, borderColor: isDone ? "rgba(61,220,151,0.3)" : colors.stroke,
                      borderRadius: radius.md, paddingVertical: 14, paddingHorizontal: 16,
                    }}
                  >
                    <View style={{
                      width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center",
                      borderWidth: 1.5, borderColor: isDone ? colors.success : colors.textMute,
                      backgroundColor: isDone ? colors.success : "transparent",
                    }}>
                      {isDone && <Text style={{ color: "#04140C", fontSize: 12, fontWeight: "800" }}>✓</Text>}
                    </View>
                    <Text style={[type.body, { color: colors.text, flex: 1 }]}>
                      {h.emoji ? `${h.emoji} ` : ""}{h.name}
                    </Text>
                    {Number(h.currentStreak || 0) > 1 && (
                      <Text style={[type.meta, { color: colors.gold }]}>{h.currentStreak}d</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Wallet today */}
        <View style={{ marginTop: spacing(8) }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: spacing(3) }}>
            <Text style={type.h2}>Wallet · today</Text>
            <Text onPress={() => router.push("/money")} style={[type.meta, { color: colors.accent }]}>Money →</Text>
          </View>
          <PressableCard onPress={() => router.push("/money")} level={2}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
              <Text style={[type.num, { color: colors.textMute }]}>₹</Text>
              <Ticker value={spentToday} style={type.numXL} />
            </View>
            <Text style={[type.meta, { marginTop: 6 }]}>
              {spentToday === 0 ? "No spend today. Quiet wallet."
                : dailyBudget > 0 ? `${fmtINR(spentToday)} of ${fmtINR(dailyBudget)} daily budget`
                : "Spent today"}
            </Text>
            {dailyBudget > 0 && (
              <View style={{ height: 6, backgroundColor: colors.surface3, borderRadius: 3, marginTop: spacing(3), overflow: "hidden" }}>
                <View style={{
                  height: "100%", borderRadius: 3, backgroundColor: spentToday > dailyBudget ? colors.danger : colors.accent,
                  width: `${Math.min(100, Math.round((spentToday / dailyBudget) * 100))}%`,
                }} />
              </View>
            )}
          </PressableCard>
        </View>

        {/* Latest memory */}
        {journals.length > 0 && (
          <View style={{ marginTop: spacing(8) }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: spacing(3) }}>
              <Text style={type.h2}>Memory</Text>
              <Text onPress={() => router.push("/journal")} style={[type.meta, { color: colors.accent }]}>Journal →</Text>
            </View>
            <PressableCard onPress={() => router.push("/journal")}>
              <Label>Latest entry</Label>
              <Text style={[type.h2, { marginTop: 8 }]} numberOfLines={1}>{journals[0].title || "Untitled"}</Text>
              {!!journals[0].body && (
                <Text style={[type.body, { marginTop: 6 }]} numberOfLines={3}>{journals[0].body}</Text>
              )}
            </PressableCard>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

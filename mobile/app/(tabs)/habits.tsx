/**
 * Habits — full list with week strip, add/delete, streaks.
 */
import React, { useState } from "react";
import { View, Text, ScrollView, RefreshControl, Pressable, TextInput, Alert, Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useHabits, useStreaks, useToggleHabit, useAddHabit, useDeleteHabit } from "@/api/hooks";
import { todayCompletion } from "@/lib/score";
import { Card, Button, Label, EmptyState } from "@/components/UI";
import { Ring } from "@/components/Ring";
import { colors, radius, spacing, type, pagePad } from "@/theme/tokens";

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"]; // getDay() order

export default function HabitsScreen() {
  const habitsQ = useHabits();
  const streaksQ = useStreaks();
  const toggle = useToggleHabit();
  const addHabit = useAddHabit();
  const delHabit = useDeleteHabit();

  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");

  const habits = habitsQ.data || [];
  const { done, total, pct } = todayCompletion(habits);
  const dayIdx = new Date().getDay();
  const showUp = Number(streaksQ.data?.showUpStreak || 0);

  const submit = () => {
    if (!name.trim()) return;
    addHabit.mutate({ name: name.trim(), emoji: emoji.trim() || undefined }, {
      onSuccess: () => { setName(""); setEmoji(""); setAdding(false); },
      onError: (e: any) => Alert.alert("Couldn't add habit", e?.message ?? "Try again."),
    });
  };

  const confirmDelete = (id: number, hname: string) => {
    Alert.alert("Delete habit?", `"${hname}" and its history will be removed.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => delHabit.mutate(id) },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ padding: pagePad, paddingBottom: spacing(10) }}
        refreshControl={<RefreshControl refreshing={habitsQ.isRefetching} onRefresh={() => habitsQ.refetch()} tintColor={colors.accent} />}
      >
        <Label>Pulse</Label>
        <Text style={[type.display, { marginTop: spacing(2) }]}>Move,{"\n"}every day.</Text>

        {/* Today + streak rings */}
        <Card style={{ flexDirection: "row", justifyContent: "space-around", marginTop: spacing(5), paddingVertical: spacing(6) }}>
          <Ring pct={pct} label={total ? `${done}/${total}` : "—"} sub="Today" />
          <Ring pct={Math.min(100, showUp * 10)} color={colors.gold} label={`${showUp}`} sub="Show-up streak" />
        </Card>

        {/* Add */}
        <Button
          title="+ Add habit"
          onPress={() => setAdding(true)}
          style={{ marginTop: spacing(4) }}
        />

        {/* List */}
        <View style={{ marginTop: spacing(6), gap: spacing(3) }}>
          {habits.length === 0 && !habitsQ.isLoading && (
            <EmptyState title="No habits yet" line="One small thing, every day. Start with something you can't fail." />
          )}
          {habits.map(h => {
            const isDone = (h.weeklyHistory || "")[dayIdx] === "1";
            const hist = (h.weeklyHistory || "0000000").split("");
            return (
              <Card key={h.id} level={isDone ? 2 : 1}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing(3) }}>
                  <Pressable
                    onPress={() => toggle.mutate({ id: h.id, isDone: !isDone })}
                    hitSlop={10}
                    style={{
                      width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center",
                      borderWidth: 1.5, borderColor: isDone ? colors.success : colors.textMute,
                      backgroundColor: isDone ? colors.success : "transparent",
                    }}
                  >
                    {isDone && <Text style={{ color: "#04140C", fontSize: 13, fontWeight: "800" }}>✓</Text>}
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <Text style={[type.h2, { fontSize: 17 }]}>
                      {h.emoji ? `${h.emoji} ` : ""}{h.name}
                    </Text>
                    {Number(h.currentStreak || 0) > 0 && (
                      <Text style={[type.meta, { color: colors.gold, marginTop: 2 }]}>
                        {h.currentStreak}-day streak
                      </Text>
                    )}
                  </View>
                  <Text onPress={() => confirmDelete(h.id, h.name)} style={[type.meta, { color: colors.textMute, padding: 6 }]}>✕</Text>
                </View>
                {/* Week strip */}
                <View style={{ flexDirection: "row", gap: 6, marginTop: spacing(3) }}>
                  {hist.map((v, i) => (
                    <View key={i} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                      <View style={{
                        width: "100%", height: 22, borderRadius: 6,
                        backgroundColor: v === "1" ? colors.accent : colors.surface3,
                        opacity: i === dayIdx ? 1 : 0.65,
                        borderWidth: i === dayIdx ? 1 : 0, borderColor: colors.accent,
                      }} />
                      <Text style={[type.meta, { fontSize: 10 }]}>{DAY_LETTERS[i]}</Text>
                    </View>
                  ))}
                </View>
              </Card>
            );
          })}
        </View>
      </ScrollView>

      {/* Add sheet */}
      <Modal visible={adding} transparent animationType="slide" onRequestClose={() => setAdding(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)" }} onPress={() => setAdding(false)} />
        <View style={{
          backgroundColor: colors.surface2, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
          padding: pagePad, paddingBottom: spacing(10),
        }}>
          <Text style={[type.h1, { marginBottom: spacing(4) }]}>New habit</Text>
          <TextInput
            style={{
              backgroundColor: colors.surface1, borderWidth: 1, borderColor: colors.stroke,
              borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 14,
              color: colors.text, fontSize: 16, marginBottom: spacing(3),
            }}
            placeholder="Read 10 pages" placeholderTextColor={colors.textMute}
            value={name} onChangeText={setName} autoFocus
          />
          <TextInput
            style={{
              backgroundColor: colors.surface1, borderWidth: 1, borderColor: colors.stroke,
              borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 14,
              color: colors.text, fontSize: 16, marginBottom: spacing(4),
            }}
            placeholder="Emoji (optional) — 📖" placeholderTextColor={colors.textMute}
            value={emoji} onChangeText={setEmoji}
          />
          <Button title="Add habit" onPress={submit} loading={addHabit.isPending} />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

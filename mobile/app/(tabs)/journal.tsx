/**
 * Journal — entries + 1–5 mood, matching the web's /api/journals contract.
 */
import React, { useState } from "react";
import { View, Text, ScrollView, RefreshControl, TextInput, Alert, Modal, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useJournals, useAddJournal, useDeleteJournal } from "@/api/hooks";
import { Card, Button, Label, EmptyState } from "@/components/UI";
import { colors, radius, spacing, type, pagePad } from "@/theme/tokens";

const MOODS = [
  { e: "😔", l: "Heavy", v: 1 }, { e: "😞", l: "Low", v: 2 }, { e: "😐", l: "Steady", v: 3 },
  { e: "🙂", l: "Good", v: 4 }, { e: "😊", l: "Radiant", v: 5 },
];

function dateOf(j: { entry_date?: string; entryDate?: string; date?: string }) {
  const d = j.entry_date || j.entryDate || j.date;
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-US", { day: "numeric", month: "short" });
}

export default function JournalScreen() {
  const journalsQ = useJournals();
  const addJournal = useAddJournal();
  const delJournal = useDeleteJournal();

  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [mood, setMood] = useState<number | undefined>();

  const journals = journalsQ.data || [];

  const submit = () => {
    if (!title.trim() && !body.trim()) { Alert.alert("Empty entry", "Write a title or a few words first."); return; }
    addJournal.mutate({ title: title.trim() || "Untitled", body: body.trim(), mood }, {
      onSuccess: () => { setTitle(""); setBody(""); setMood(undefined); setWriting(false); },
      onError: (e: any) => Alert.alert("Couldn't save", e?.message ?? "Try again."),
    });
  };

  const confirmDelete = (id: number) => {
    Alert.alert("Delete entry?", "This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => delJournal.mutate(id) },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ padding: pagePad, paddingBottom: spacing(10) }}
        refreshControl={<RefreshControl refreshing={journalsQ.isRefetching} onRefresh={() => journalsQ.refetch()} tintColor={colors.accent} />}
      >
        <Label>Memory</Label>
        <Text style={[type.display, { marginTop: spacing(2) }]}>What happened{"\n"}today?</Text>

        <Button title="✎  Write an entry" onPress={() => setWriting(true)} style={{ marginTop: spacing(5) }} />

        <View style={{ marginTop: spacing(6), gap: spacing(3) }}>
          {journals.length === 0 && !journalsQ.isLoading && (
            <EmptyState title="No entries yet" line="Write your first moment. Two sentences count." />
          )}
          {journals.map(j => (
            <Card key={j.id}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Label>{dateOf(j)}</Label>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing(3) }}>
                  {!!j.mood && <Text style={{ fontSize: 16 }}>{MOODS.find(m => m.v === j.mood)?.e}</Text>}
                  <Text onPress={() => confirmDelete(j.id)} style={[type.meta, { color: colors.textMute, padding: 4 }]}>✕</Text>
                </View>
              </View>
              <Text style={[type.h2, { marginTop: 8 }]}>{j.title || "Untitled"}</Text>
              {!!j.body && <Text style={[type.body, { marginTop: 6 }]} numberOfLines={4}>{j.body}</Text>}
            </Card>
          ))}
        </View>
      </ScrollView>

      {/* Write sheet */}
      <Modal visible={writing} transparent animationType="slide" onRequestClose={() => setWriting(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)" }} onPress={() => setWriting(false)} />
        <View style={{
          backgroundColor: colors.surface2, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
          padding: pagePad, paddingBottom: spacing(10),
        }}>
          <Text style={[type.h1, { marginBottom: spacing(4) }]}>New entry</Text>
          <TextInput
            style={{
              backgroundColor: colors.surface1, borderWidth: 1, borderColor: colors.stroke,
              borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 14,
              color: colors.text, fontSize: 16, marginBottom: spacing(3),
            }}
            placeholder="Title" placeholderTextColor={colors.textMute}
            value={title} onChangeText={setTitle} autoFocus
          />
          <TextInput
            style={{
              backgroundColor: colors.surface1, borderWidth: 1, borderColor: colors.stroke,
              borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 14,
              color: colors.text, fontSize: 16, marginBottom: spacing(4),
              minHeight: 110, textAlignVertical: "top",
            }}
            placeholder="What's on your mind…" placeholderTextColor={colors.textMute}
            value={body} onChangeText={setBody} multiline
          />
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: spacing(4) }}>
            {MOODS.map(m => (
              <Pressable
                key={m.v}
                onPress={() => setMood(mood === m.v ? undefined : m.v)}
                style={{
                  flex: 1, marginHorizontal: 3, paddingVertical: 10, alignItems: "center",
                  borderRadius: radius.sm, borderWidth: 1,
                  borderColor: mood === m.v ? colors.accent : colors.stroke,
                  backgroundColor: mood === m.v ? colors.accentGlow : colors.surface1,
                }}
              >
                <Text style={{ fontSize: 20 }}>{m.e}</Text>
                <Text style={[type.meta, { fontSize: 9, marginTop: 2 }]}>{m.l}</Text>
              </Pressable>
            ))}
          </View>
          <Button title="Save entry" onPress={submit} loading={addJournal.isPending} />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

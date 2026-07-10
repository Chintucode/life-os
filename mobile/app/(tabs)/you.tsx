/**
 * You — profile, connection info, sign out.
 */
import React from "react";
import { View, Text, ScrollView, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/api/client";
import { useHabits, useJournals, useExpenses } from "@/api/hooks";
import { Card, Button, Label } from "@/components/UI";
import { colors, spacing, type, pagePad } from "@/theme/tokens";

export default function YouScreen() {
  const { username, logout } = useAuth();
  const habits = useHabits().data || [];
  const journals = useJournals().data || [];
  const expenses = useExpenses().data || [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: pagePad, paddingBottom: spacing(10) }}>
        <Label>You</Label>
        <Text style={[type.display, { marginTop: spacing(2) }]}>{username || "Your account"}</Text>

        <Card style={{ marginTop: spacing(5), flexDirection: "row", justifyContent: "space-around", paddingVertical: spacing(6) }}>
          {[
            { n: habits.length, l: "Habits" },
            { n: journals.length, l: "Entries" },
            { n: expenses.length, l: "Expenses" },
          ].map(s => (
            <View key={s.l} style={{ alignItems: "center" }}>
              <Text style={type.num}>{s.n}</Text>
              <Label style={{ marginTop: 4, fontSize: 10 }}>{s.l}</Label>
            </View>
          ))}
        </Card>

        <Card style={{ marginTop: spacing(4) }}>
          <Label>Connected to</Label>
          <Text style={[type.body, { color: colors.text, marginTop: 6 }]} numberOfLines={1}>{API_URL}</Text>
          <Text style={[type.meta, { marginTop: 4 }]}>
            Change via EXPO_PUBLIC_API_URL in mobile/.env, then restart Expo.
          </Text>
        </Card>

        <Card style={{ marginTop: spacing(4) }}>
          <Label>Coming next</Label>
          <Text style={[type.body, { marginTop: 6 }]}>
            90-Day Reset · Lines · Monthly Wrapped · AI Coach · notifications — v2, once the core loop feels right on your phone.
          </Text>
        </Card>

        <Button
          title="Sign out" variant="danger" style={{ marginTop: spacing(6) }}
          onPress={() => Alert.alert("Sign out?", "", [
            { text: "Cancel", style: "cancel" },
            { text: "Sign out", style: "destructive", onPress: logout },
          ])}
        />

        <Text style={[type.meta, { textAlign: "center", marginTop: spacing(6) }]}>Life OS mobile · v1.0.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

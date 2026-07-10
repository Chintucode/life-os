/**
 * Money — the Jupiter/CRED home turf. Month-spend hero, wallet setup sheet
 * (collapsed once configured, same UX as the web), where-it-went bars,
 * recent transactions, add-expense sheet with keyword auto-categorisation.
 */
import React, { useMemo, useState } from "react";
import { View, Text, ScrollView, RefreshControl, TextInput, Alert, Modal, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useExpenses, useWallet, useSaveWallet, useAddExpense, useDeleteExpense } from "@/api/hooks";
import { fmtINR, todayKey } from "@/lib/score";
import { CATEGORY_LABEL } from "@/api/types";
import { Card, Button, Label, Chip } from "@/components/UI";
import { Ticker } from "@/components/Ticker";
import { colors, radius, spacing, type, pagePad } from "@/theme/tokens";

// Same keyword map the web quick-log uses
const KMAP: Record<string, string[]> = {
  food:        ["swiggy","zomato","food","lunch","dinner","breakfast","coffee","tea","chai","restaurant","biryani","pizza"],
  transport:   ["uber","ola","auto","rapido","petrol","fuel","bus","train","metro","cab"],
  clothes:     ["myntra","ajio","clothes","shoes","shirt","jeans","kurta","dress"],
  electronics: ["amazon","flipkart","phone","laptop","charger","earphones","gadget"],
  health:      ["pharmacy","medicine","gym","doctor","hospital","protein","apollo"],
  housing:     ["rent","electricity","wifi","internet","maintenance","gas","water"],
  savings:     ["sip","mutual fund","gold","fd","investment","zerodha","groww"],
};

function monthPrefix() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const sheetInput = {
  backgroundColor: colors.surface1, borderWidth: 1, borderColor: colors.stroke,
  borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 14,
  color: colors.text, fontSize: 16, marginBottom: spacing(3),
} as const;

export default function MoneyScreen() {
  const expensesQ = useExpenses();
  const walletQ = useWallet();
  const saveWallet = useSaveWallet();
  const addExpense = useAddExpense();
  const delExpense = useDeleteExpense();

  const [addOpen, setAddOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [cat, setCat] = useState("random");
  const [income, setIncome] = useState("");
  const [budget, setBudget] = useState("");
  const [savings, setSavings] = useState("");

  const expenses = expensesQ.data || [];
  const wallet = walletQ.data || {};
  const configured = Number(wallet.income || 0) > 0 || Number(wallet.budget || 0) > 0 || Number(wallet.savings || 0) > 0;

  const ym = monthPrefix();
  const monthSpend = useMemo(() => expenses
    .filter(e => String(e.date || "").startsWith(ym))
    .reduce((s, e) => s + Number(e.amount || 0), 0), [expenses]);
  const todaySpend = useMemo(() => expenses
    .filter(e => String(e.date || "").startsWith(todayKey()))
    .reduce((s, e) => s + Number(e.amount || 0), 0), [expenses]);

  const byCategory = useMemo(() => {
    const m: Record<string, number> = {};
    expenses.filter(e => String(e.date || "").startsWith(ym))
      .forEach(e => { const c = e.category || "random"; m[c] = (m[c] || 0) + Number(e.amount || 0); });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [expenses]);
  const maxCat = Math.max(...byCategory.map(([, v]) => v), 1);

  const incomeNum = Number(wallet.income || 0);
  const remaining = Math.max(0, incomeNum - monthSpend);

  const onTitleChange = (v: string) => {
    setTitle(v);
    const lower = v.toLowerCase();
    for (const [c, words] of Object.entries(KMAP)) {
      if (words.some(w => lower.includes(w))) { setCat(c); return; }
    }
  };

  const submitExpense = () => {
    const amt = parseFloat(amount);
    if (!title.trim() || !amt || amt <= 0) { Alert.alert("Missing info", "Enter a title and amount."); return; }
    addExpense.mutate({ title: title.trim(), amount: amt, category: cat }, {
      onSuccess: () => { setTitle(""); setAmount(""); setCat("random"); setAddOpen(false); },
      onError: (e: any) => Alert.alert("Couldn't add", e?.message ?? "Try again."),
    });
  };

  const openWalletSheet = () => {
    setIncome(wallet.income ? String(wallet.income) : "");
    setBudget(wallet.budget ? String(wallet.budget) : "");
    setSavings(wallet.savings ? String(wallet.savings) : "");
    setWalletOpen(true);
  };

  const submitWallet = () => {
    saveWallet.mutate({
      ...wallet,
      income: Number(income || 0), budget: Number(budget || 0), savings: Number(savings || 0),
    }, {
      onSuccess: () => setWalletOpen(false),
      onError: (e: any) => Alert.alert("Couldn't save", e?.message ?? "Try again."),
    });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ padding: pagePad, paddingBottom: spacing(10) }}
        refreshControl={<RefreshControl refreshing={expensesQ.isRefetching} onRefresh={() => { expensesQ.refetch(); walletQ.refetch(); }} tintColor={colors.accent} />}
      >
        <Label>Wallet · {new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" })}</Label>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4, marginTop: spacing(2) }}>
          <Text style={[type.numXL, { color: colors.textMute, fontSize: 32 }]}>₹</Text>
          <Ticker value={monthSpend} style={[type.numXL, { fontSize: 52 }]} />
        </View>
        <Text style={[type.body, { marginTop: 6 }]}>
          {incomeNum > 0
            ? `${Math.round((monthSpend / incomeNum) * 100)}% of income spent · ${fmtINR(remaining)} left`
            : configured ? "Spent this month" : "Set up your wallet to see runway."}
        </Text>

        <Button title="+ Add expense" onPress={() => setAddOpen(true)} style={{ marginTop: spacing(5) }} />

        {/* Wallet summary / setup */}
        {configured ? (
          <Card style={{ marginTop: spacing(4), flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View style={{ flexDirection: "row", gap: spacing(6) }}>
              <View><Label style={{ fontSize: 9 }}>Income</Label><Text style={[type.num, { fontSize: 17, marginTop: 2 }]}>{wallet.income ? fmtINR(Number(wallet.income)) : "—"}</Text></View>
              <View><Label style={{ fontSize: 9 }}>Budget</Label><Text style={[type.num, { fontSize: 17, marginTop: 2 }]}>{wallet.budget ? fmtINR(Number(wallet.budget)) : "—"}</Text></View>
              <View><Label style={{ fontSize: 9 }}>Savings</Label><Text style={[type.num, { fontSize: 17, marginTop: 2 }]}>{wallet.savings ? fmtINR(Number(wallet.savings)) : "—"}</Text></View>
            </View>
            <Text onPress={openWalletSheet} style={[type.meta, { color: colors.accent, padding: 6 }]}>Edit</Text>
          </Card>
        ) : (
          <Card level={2} style={{ marginTop: spacing(4) }}>
            <Label>Set up your wallet · 30 seconds</Label>
            <Text style={[type.body, { marginTop: 6, marginBottom: spacing(3) }]}>
              Income, budget, savings target — that's all the runway math needs.
            </Text>
            <Button title="Set up" variant="ghost" onPress={openWalletSheet} />
          </Card>
        )}

        {/* Today */}
        <Card style={{ marginTop: spacing(4) }}>
          <Label>Spent today</Label>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4, marginTop: 6 }}>
            <Text style={[type.num, { color: colors.textMute, fontSize: 20 }]}>₹</Text>
            <Ticker value={todaySpend} style={type.num} />
          </View>
        </Card>

        {/* Where it went */}
        <View style={{ marginTop: spacing(7) }}>
          <Text style={[type.h2, { marginBottom: spacing(3) }]}>Where it went</Text>
          <Card>
            {byCategory.length === 0 ? (
              <Text style={[type.body, { textAlign: "center", paddingVertical: spacing(3) }]}>
                Nothing spent yet this month. A quiet wallet.
              </Text>
            ) : byCategory.map(([id, amt], i) => (
              <View key={id} style={{ paddingVertical: 10, borderBottomWidth: i < byCategory.length - 1 ? 1 : 0, borderBottomColor: colors.stroke }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
                  <Text style={[type.body, { color: colors.text }]}>{CATEGORY_LABEL[id] || id}</Text>
                  <Text style={[type.body, { color: colors.text, fontVariant: ["tabular-nums"] }]}>{fmtINR(amt)}</Text>
                </View>
                <View style={{ height: 5, backgroundColor: colors.surface3, borderRadius: 3, overflow: "hidden" }}>
                  <View style={{ height: "100%", width: `${Math.max(4, Math.round((amt / maxCat) * 100))}%`, backgroundColor: colors.accent, borderRadius: 3 }} />
                </View>
              </View>
            ))}
          </Card>
        </View>

        {/* Recent */}
        <View style={{ marginTop: spacing(7) }}>
          <Text style={[type.h2, { marginBottom: spacing(3) }]}>Recent</Text>
          <Card style={{ paddingVertical: 4 }}>
            {expenses.length === 0 ? (
              <Text style={[type.body, { textAlign: "center", paddingVertical: spacing(4) }]}>No transactions yet.</Text>
            ) : expenses.slice(0, 12).map((e, i) => (
              <View key={e.id} style={{
                flexDirection: "row", alignItems: "center", paddingVertical: 12,
                borderBottomWidth: i < Math.min(12, expenses.length) - 1 ? 1 : 0, borderBottomColor: colors.stroke,
              }}>
                <View style={{ flex: 1 }}>
                  <Text style={[type.body, { color: colors.text }]} numberOfLines={1}>{e.title}</Text>
                  <Text style={[type.meta, { marginTop: 2 }]}>
                    {CATEGORY_LABEL[e.category || "random"]} · {String(e.date || "").slice(0, 10)}
                  </Text>
                </View>
                <Text style={[type.body, { color: colors.text, fontVariant: ["tabular-nums"] }]}>{fmtINR(Number(e.amount))}</Text>
                <Text
                  onPress={() => Alert.alert("Delete expense?", e.title, [
                    { text: "Cancel", style: "cancel" },
                    { text: "Delete", style: "destructive", onPress: () => delExpense.mutate(e.id) },
                  ])}
                  style={[type.meta, { color: colors.textMute, paddingLeft: spacing(3), padding: 4 }]}
                >✕</Text>
              </View>
            ))}
          </Card>
        </View>
      </ScrollView>

      {/* Add expense sheet */}
      <Modal visible={addOpen} transparent animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)" }} onPress={() => setAddOpen(false)} />
        <View style={{
          backgroundColor: colors.surface2, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
          padding: pagePad, paddingBottom: spacing(10),
        }}>
          <Text style={[type.h1, { marginBottom: spacing(4) }]}>Add expense</Text>
          <TextInput style={sheetInput} placeholder="Coffee, auto, Swiggy…" placeholderTextColor={colors.textMute}
            value={title} onChangeText={onTitleChange} autoFocus />
          <TextInput style={sheetInput} placeholder="₹ Amount" placeholderTextColor={colors.textMute}
            value={amount} onChangeText={setAmount} keyboardType="decimal-pad" inputMode="decimal" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
            {Object.keys(CATEGORY_LABEL).map(k => (
              <Chip key={k} label={CATEGORY_LABEL[k]} active={cat === k} onPress={() => setCat(k)} />
            ))}
          </ScrollView>
          <Button title="Add expense" onPress={submitExpense} loading={addExpense.isPending} style={{ marginTop: spacing(4) }} />
        </View>
      </Modal>

      {/* Wallet setup sheet */}
      <Modal visible={walletOpen} transparent animationType="slide" onRequestClose={() => setWalletOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)" }} onPress={() => setWalletOpen(false)} />
        <View style={{
          backgroundColor: colors.surface2, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
          padding: pagePad, paddingBottom: spacing(10),
        }}>
          <Text style={[type.h1, { marginBottom: spacing(1) }]}>{configured ? "Edit wallet" : "Set up your wallet"}</Text>
          <Text style={[type.body, { marginBottom: spacing(4) }]}>Monthly numbers — the budget drives Today's daily bar.</Text>
          <TextInput style={sheetInput} placeholder="Monthly income (₹)" placeholderTextColor={colors.textMute}
            value={income} onChangeText={setIncome} keyboardType="number-pad" autoFocus />
          <TextInput style={sheetInput} placeholder="Monthly budget (₹)" placeholderTextColor={colors.textMute}
            value={budget} onChangeText={setBudget} keyboardType="number-pad" />
          <TextInput style={sheetInput} placeholder="Savings target (₹)" placeholderTextColor={colors.textMute}
            value={savings} onChangeText={setSavings} keyboardType="number-pad" />
          <Button title="Save" onPress={submitWallet} loading={saveWallet.isPending} style={{ marginTop: spacing(1) }} />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/**
 * Core UI primitives — Card, PressableCard, Button, Label, EmptyState, Chip.
 * CRED-style: tonal surfaces, 0.97 press-scale + haptic, generous padding.
 */
import React from "react";
import {
  View, Text, Pressable, StyleSheet, ViewStyle, TextStyle,
  ActivityIndicator, StyleProp,
} from "react-native";
import * as Haptics from "expo-haptics";
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from "react-native-reanimated";
import { colors, radius, spacing, type } from "@/theme/tokens";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Card({ children, style, level = 1 }: {
  children: React.ReactNode; style?: StyleProp<ViewStyle>; level?: 1 | 2 | 3;
}) {
  const bg = level === 1 ? colors.surface1 : level === 2 ? colors.surface2 : colors.surface3;
  return <View style={[styles.card, { backgroundColor: bg }, style]}>{children}</View>;
}

export function PressableCard({ children, onPress, style, level = 1 }: {
  children: React.ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; level?: 1 | 2 | 3;
}) {
  const scale = useSharedValue(1);
  const aStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const bg = level === 1 ? colors.surface1 : level === 2 ? colors.surface2 : colors.surface3;
  return (
    <AnimatedPressable
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress?.(); }}
      onPressIn={() => { scale.value = withSpring(0.97, { damping: 20, stiffness: 300 }); }}
      onPressOut={() => { scale.value = withSpring(1, { damping: 20, stiffness: 300 }); }}
      style={[styles.card, { backgroundColor: bg }, aStyle, style]}
    >
      {children}
    </AnimatedPressable>
  );
}

export function Button({ title, onPress, variant = "primary", loading, disabled, style }: {
  title: string; onPress?: () => void;
  variant?: "primary" | "ghost" | "danger";
  loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const scale = useSharedValue(1);
  const aStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const base: ViewStyle =
    variant === "primary" ? { backgroundColor: colors.accentDeep }
    : variant === "danger" ? { backgroundColor: "rgba(255,107,107,0.12)", borderWidth: 1, borderColor: "rgba(255,107,107,0.35)" }
    : { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.stroke };
  const textColor: TextStyle =
    variant === "primary" ? { color: colors.onAccent }
    : variant === "danger" ? { color: colors.danger }
    : { color: colors.text };
  return (
    <AnimatedPressable
      disabled={disabled || loading}
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onPress?.(); }}
      onPressIn={() => { scale.value = withSpring(0.97, { damping: 20, stiffness: 300 }); }}
      onPressOut={() => { scale.value = withSpring(1, { damping: 20, stiffness: 300 }); }}
      style={[styles.button, base, (disabled || loading) && { opacity: 0.5 }, aStyle, style]}
    >
      {loading
        ? <ActivityIndicator color={variant === "primary" ? colors.onAccent : colors.text} />
        : <Text style={[styles.buttonText, textColor]}>{title}</Text>}
    </AnimatedPressable>
  );
}

export function Label({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[type.label, style]}>{children}</Text>;
}

export function EmptyState({ title, line }: { title: string; line: string }) {
  return (
    <Card style={{ alignItems: "center", paddingVertical: spacing(9) }}>
      <Text style={[type.h2, { marginBottom: 6 }]}>{title}</Text>
      <Text style={[type.body, { textAlign: "center" }]}>{line}</Text>
    </Card>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      onPress={() => { Haptics.selectionAsync(); onPress?.(); }}
      style={[styles.chip, active && { backgroundColor: colors.accentGlow, borderColor: colors.accent }]}
    >
      <Text style={[type.meta, active && { color: colors.accent, fontWeight: "600" }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    padding: spacing(5),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.stroke,
  },
  button: {
    borderRadius: radius.md,
    paddingVertical: 15,
    paddingHorizontal: spacing(6),
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 15, fontWeight: "600", letterSpacing: 0.2 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.stroke,
    backgroundColor: colors.surface1,
  },
});

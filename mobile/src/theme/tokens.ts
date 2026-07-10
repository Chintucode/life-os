/**
 * Life OS mobile — design tokens.
 * Language: CRED/Jupiter-style dark. Deep charcoal base, tonal elevation
 * (lighter surface = higher), one indigo accent, gold for rewards only.
 */

export const colors = {
  // Surfaces — depth via tone, not shadows
  bg:       "#0D0F12",
  surface1: "#16191E",
  surface2: "#1E2228",
  surface3: "#262B33",
  stroke:   "#2A2F36",

  // Text
  text:     "#F2F3F5",
  textDim:  "#9AA1AC",
  textMute: "#5C6470",

  // Accent — Life OS indigo, brightened for dark
  accent:      "#8B7CF6",
  accentDeep:  "#6C5CE7",
  accentGlow:  "rgba(139, 124, 246, 0.16)",

  // Semantic
  success: "#3DDC97",
  danger:  "#FF6B6B",
  warning: "#FFC145",
  gold:    "#D4AF37", // streaks & celebrations only — scarcity keeps it special

  // On-accent
  onAccent: "#FFFFFF",
} as const;

export const radius = {
  sm: 12,
  md: 16,
  card: 20,
  sheet: 28,
  pill: 999,
} as const;

export const spacing = (n: number) => n * 4;

import type { TextStyle } from "react-native";

export const type = {
  display: { fontSize: 34, fontWeight: "700", letterSpacing: -0.8, color: colors.text },
  h1:      { fontSize: 26, fontWeight: "700", letterSpacing: -0.5, color: colors.text },
  h2:      { fontSize: 20, fontWeight: "600", letterSpacing: -0.3, color: colors.text },
  num:     { fontSize: 28, fontWeight: "700", letterSpacing: -0.5, color: colors.text, fontVariant: ["tabular-nums"] },
  numXL:   { fontSize: 44, fontWeight: "700", letterSpacing: -1.2, color: colors.text, fontVariant: ["tabular-nums"] },
  body:    { fontSize: 15, fontWeight: "400", color: colors.textDim, lineHeight: 22 },
  label:   { fontSize: 11, fontWeight: "600", letterSpacing: 1.2, color: colors.textMute, textTransform: "uppercase" },
  meta:    { fontSize: 13, fontWeight: "400", color: colors.textMute },
} satisfies Record<string, TextStyle>;

export const pagePad = spacing(5); // 20

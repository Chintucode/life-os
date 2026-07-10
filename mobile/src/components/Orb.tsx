/**
 * Orb — the Life OS aura, mobile edition.
 * A breathing gradient sphere whose hue tracks the day's average score.
 * Gray when quiet → indigo when alive → warm gold at radiant.
 */
import React, { useEffect } from "react";
import { View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  useSharedValue, useAnimatedStyle, withRepeat, withTiming, Easing,
} from "react-native-reanimated";

function palette(avg: number): [string, string, string] {
  if (avg >= 80) return ["#F5D97E", "#D4AF37", "#6C5CE7"];   // radiant — gold kiss
  if (avg >= 55) return ["#A897FF", "#8B7CF6", "#4837B8"];   // focused — full indigo
  if (avg >= 30) return ["#7A72B8", "#565080", "#2E2B4D"];   // steady — muted indigo
  if (avg > 0)   return ["#5A5E6B", "#3C4049", "#23262D"];   // drifting — slate
  return ["#3A3E46", "#2A2D34", "#1A1C21"];                  // quiet — charcoal
}

export function Orb({ avg = 0, size = 160 }: { avg?: number; size?: number }) {
  const breathe = useSharedValue(1);
  const glow = useSharedValue(0.35);

  useEffect(() => {
    breathe.value = withRepeat(
      withTiming(1.045, { duration: 2600, easing: Easing.inOut(Easing.sin) }),
      -1, true
    );
    glow.value = withRepeat(
      withTiming(0.6, { duration: 2600, easing: Easing.inOut(Easing.sin) }),
      -1, true
    );
  }, []);

  const orbStyle = useAnimatedStyle(() => ({ transform: [{ scale: breathe.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  const [c1, c2, c3] = palette(avg);

  return (
    <View style={{ width: size * 1.4, height: size * 1.4, alignItems: "center", justifyContent: "center" }}>
      {/* Glow halo */}
      <Animated.View
        style={[{
          position: "absolute",
          width: size * 1.35, height: size * 1.35, borderRadius: size,
          backgroundColor: c2, opacity: 0.35,
        }, glowStyle]}
      />
      {/* Sphere */}
      <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, overflow: "hidden" }, orbStyle]}>
        <LinearGradient
          colors={[c1, c2, c3]}
          start={{ x: 0.25, y: 0.15 }}
          end={{ x: 0.8, y: 1 }}
          style={{ flex: 1 }}
        />
      </Animated.View>
    </View>
  );
}

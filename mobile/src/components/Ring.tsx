/**
 * Ring — circular progress (habit completion, budget usage).
 */
import React, { useEffect } from "react";
import { View, Text } from "react-native";
import Svg, { Circle } from "react-native-svg";
import Animated, {
  useSharedValue, useAnimatedProps, withTiming, Easing,
} from "react-native-reanimated";
import { colors, type } from "@/theme/tokens";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function Ring({ pct, size = 72, stroke = 6, color = colors.accent, label, sub }: {
  pct: number; size?: number; stroke?: number; color?: string; label?: string; sub?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(Math.min(100, Math.max(0, pct)) / 100, {
      duration: 1100,
      easing: Easing.out(Easing.exp),
    });
  }, [pct]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: c * (1 - progress.value),
  }));

  return (
    <View style={{ width: size, alignItems: "center" }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r}
          stroke={colors.surface3} strokeWidth={stroke} fill="none" />
        <AnimatedCircle cx={size / 2} cy={size / 2} r={r}
          stroke={color} strokeWidth={stroke} fill="none"
          strokeLinecap="round" strokeDasharray={c}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {label != null && (
        <View style={{ position: "absolute", top: 0, bottom: sub ? 14 : 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" }}>
          <Text style={[type.num, { fontSize: size / 4.2 }]}>{label}</Text>
        </View>
      )}
      {sub != null && <Text style={[type.meta, { marginTop: 6 }]}>{sub}</Text>}
    </View>
  );
}

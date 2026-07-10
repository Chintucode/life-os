import React from "react";
import { Tabs } from "expo-router";
import { Text, type ColorValue } from "react-native";
import { colors } from "@/theme/tokens";

function Icon({ glyph, color }: { glyph: string; color: ColorValue }) {
  return <Text style={{ fontSize: 22, color }}>{glyph}</Text>;
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface1,
          borderTopColor: colors.stroke,
          borderTopWidth: 1,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMute,
        tabBarLabelStyle: { fontSize: 10, fontWeight: "600", letterSpacing: 0.4 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index"   options={{ title: "Today",   tabBarIcon: ({ color }) => <Icon glyph="◉" color={color} /> }} />
      <Tabs.Screen name="habits"  options={{ title: "Habits",  tabBarIcon: ({ color }) => <Icon glyph="✓" color={color} /> }} />
      <Tabs.Screen name="journal" options={{ title: "Journal", tabBarIcon: ({ color }) => <Icon glyph="✎" color={color} /> }} />
      <Tabs.Screen name="money"   options={{ title: "Money",   tabBarIcon: ({ color }) => <Icon glyph="₹" color={color} /> }} />
      <Tabs.Screen name="you"     options={{ title: "You",     tabBarIcon: ({ color }) => <Icon glyph="◎" color={color} /> }} />
    </Tabs>
  );
}

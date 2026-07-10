/**
 * Login / Register — the first CRED impression: dark, centered, minimal.
 */
import React, { useEffect, useState } from "react";
import {
  View, Text, TextInput, KeyboardAvoidingView, Platform, ScrollView, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import * as Google from "expo-auth-session/providers/google";
import { useAuth } from "@/lib/auth";
import { isGoogleConfigured, GOOGLE_WEB_CLIENT_ID, firebaseIdTokenFromGoogle } from "@/lib/googleAuth";
import { Button } from "@/components/UI";
import { Orb } from "@/components/Orb";
import { colors, radius, spacing, type, pagePad } from "@/theme/tokens";

WebBrowser.maybeCompleteAuthSession();

const inputStyle = {
  backgroundColor: colors.surface1,
  borderWidth: 1,
  borderColor: colors.stroke,
  borderRadius: radius.md,
  paddingHorizontal: 16,
  paddingVertical: 14,
  color: colors.text,
  fontSize: 16,
  marginBottom: spacing(3),
} as const;

export default function LoginScreen() {
  const { login, register, loginWithFirebaseIdToken } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  const googleEnabled = isGoogleConfigured();
  // useIdTokenAuthRequest → response.params.id_token, which Firebase's
  // GoogleAuthProvider.credential() accepts directly.
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: googleEnabled ? GOOGLE_WEB_CLIENT_ID : "unconfigured.apps.googleusercontent.com",
  });

  useEffect(() => {
    (async () => {
      const idToken = response?.type === "success" ? (response.params as any)?.id_token : null;
      if (idToken) {
        try {
          setBusy(true);
          const fbToken = await firebaseIdTokenFromGoogle(idToken);
          await loginWithFirebaseIdToken(fbToken);
        } catch (e: any) {
          Alert.alert("Google sign-in failed", e?.message ?? "Try username & password instead.");
        } finally {
          setBusy(false);
        }
      }
    })();
  }, [response]);

  const submit = async () => {
    if (!username.trim() || !password) { Alert.alert("Missing info", "Enter username and password."); return; }
    try {
      setBusy(true);
      if (mode === "login") await login(username.trim(), password);
      else await register(username.trim(), password, email.trim() || undefined);
    } catch (e: any) {
      Alert.alert(mode === "login" ? "Login failed" : "Registration failed", e?.message ?? "Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: pagePad }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ alignItems: "center", marginBottom: spacing(6) }}>
            <Orb avg={60} size={96} />
            <Text style={[type.display, { marginTop: spacing(2) }]}>Life OS</Text>
            <Text style={[type.body, { marginTop: 6, textAlign: "center" }]}>
              Habits. Money. Mind. One quiet system.
            </Text>
          </View>

          <TextInput
            style={inputStyle} placeholder="Username" placeholderTextColor={colors.textMute}
            autoCapitalize="none" autoCorrect={false} value={username} onChangeText={setUsername}
          />
          {mode === "register" && (
            <TextInput
              style={inputStyle} placeholder="Email (for your monthly Aura card)" placeholderTextColor={colors.textMute}
              autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail}
            />
          )}
          <TextInput
            style={inputStyle} placeholder="Password" placeholderTextColor={colors.textMute}
            secureTextEntry value={password} onChangeText={setPassword}
          />

          <Button
            title={mode === "login" ? "Log in" : "Create account"}
            onPress={submit} loading={busy} style={{ marginTop: spacing(2) }}
          />

          {googleEnabled && (
            <Button
              title="Continue with Google" variant="ghost" disabled={!request || busy}
              onPress={() => promptAsync()} style={{ marginTop: spacing(3) }}
            />
          )}

          <Text
            onPress={() => setMode(mode === "login" ? "register" : "login")}
            style={[type.body, { textAlign: "center", marginTop: spacing(6), color: colors.accent }]}
          >
            {mode === "login" ? "New here? Create an account" : "Have an account? Log in"}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

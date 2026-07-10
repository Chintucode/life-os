/**
 * Google sign-in via expo-auth-session + Firebase JS SDK.
 * Flow: Google OAuth (system browser) → Google idToken
 *       → Firebase signInWithCredential → Firebase idToken
 *       → backend /api/auth/firebase-login → Life OS JWT.
 *
 * Requires EXPO_PUBLIC_FIREBASE_* and EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in .env.
 * If unset, isGoogleConfigured() is false and the UI hides the button.
 * Note: inside Expo Go this flow can be finicky (redirect handling); it is
 * fully reliable in a dev build / real APK. Password login always works.
 */
import { initializeApp, getApps } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithCredential } from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
};

export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || "";

export function isGoogleConfigured() {
  return !!(firebaseConfig.apiKey && firebaseConfig.projectId && GOOGLE_WEB_CLIENT_ID);
}

/** Exchange a Google idToken for a Firebase idToken. */
export async function firebaseIdTokenFromGoogle(googleIdToken: string): Promise<string> {
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const cred = GoogleAuthProvider.credential(googleIdToken);
  const result = await signInWithCredential(auth, cred);
  return result.user.getIdToken();
}

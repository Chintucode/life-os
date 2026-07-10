# Life OS — Mobile (Android)

React Native + Expo (SDK 57) client for the Life OS Spring Boot backend. Dark, CRED/Jupiter-inspired UI. Completely separate from the web app — `src/main/resources/static` is untouched.

## Run on your OnePlus (Expo Go)

1. **Install Expo Go** from the Play Store on your phone.

2. **Start the backend** on your Mac (from the repo root):
   ```bash
   ./mvnw spring-boot:run
   ```

3. **Point the app at your Mac** — phone and Mac must be on the same Wi-Fi:
   ```bash
   cd mobile
   cp .env.example .env
   ipconfig getifaddr en0     # your Mac's LAN IP
   # put it in .env →  EXPO_PUBLIC_API_URL=http://<that-ip>:8080
   ```

4. **Install deps & start** (first time):
   ```bash
   npm install
   npx expo install --fix     # aligns every native package to SDK 57
   npx expo start
   ```

5. **Scan the QR** with Expo Go on your phone. Log in with the same username/password you use on the web.

## Google sign-in (optional)

Password login works out of the box. To enable the Google button, fill the `EXPO_PUBLIC_FIREBASE_*` and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` values in `.env` (Firebase Console → Project settings → Web app; Authentication → Google → Web client ID). Note: inside Expo Go the OAuth redirect can be flaky — it becomes fully reliable in the dev-build/APK stage.

## Building a real APK (when ready)

```bash
npm install -g eas-cli
eas login                    # free Expo account
eas build -p android --profile preview
```
This produces an installable `.apk` in the cloud. We'll set up `eas.json` when we get there.

## Structure

```
app/                    expo-router screens
  _layout.tsx           providers + auth gate
  login.tsx             login/register + Google
  (tabs)/               Today · Habits · Journal · Money · You
src/
  api/                  fetch client, typed hooks (TanStack Query, optimistic ticks)
  lib/                  auth context, score.ts (1:1 port of web score.js), Google auth
  components/           Card/Button/Ticker/Ring/Orb — CRED-style primitives
  theme/tokens.ts       colors, type, spacing
```

## Design language

Deep charcoal (#0D0F12) with tonal elevation, one indigo accent (#8B7CF6), gold reserved for streaks, tabular-num tickers that count up, 0.97 press-scale with haptics, bottom sheets for every form. The aura orb breathes and shifts color with your day's average score — same formulas as the web (`src/lib/score.ts`).

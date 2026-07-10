# Life OS — Android App Plan (React Native + Expo, CRED-style UI)

Decisions locked 2026-07-10: React Native (Expo) · CRED-style dark UI on mobile only · existing Spring Boot REST backend reused as-is.

## 1. Architecture

```
life-os-mobile/            (new sibling repo or /mobile folder)
├── app/                   expo-router file-based screens
│   ├── (auth)/login.tsx
│   ├── (tabs)/index.tsx       Today
│   ├── (tabs)/habits.tsx
│   ├── (tabs)/journal.tsx
│   ├── (tabs)/money.tsx
│   └── (modals)/...           aura, reflections, reset, settings
├── src/
│   ├── api/               typed client over existing REST endpoints
│   ├── components/        design-system primitives
│   ├── hooks/
│   └── theme/             tokens (below)
```

- **Stack:** Expo SDK (latest), TypeScript, expo-router, TanStack Query (server state), Zustand (local state), Reanimated 3 + Moti (animation), expo-secure-store (JWT), expo-haptics.
- **Backend reuse:** zero backend changes needed. The app talks to the same controllers (Auth, Habit, Journal, Expense, Wallet, Dashboard, Coach, Push…). Add the app's origin to `CORS_ALLOWED_ORIGINS` only if using web debug; native requests don't need CORS.
- **Auth:** POST /auth login → store JWT in SecureStore → axios interceptor attaches `Authorization: Bearer`. Handle 401 → silent refresh or re-login.
- **Push:** replace web-push/VAPID with FCM via `expo-notifications`; you already have `google-services.json` + FirebaseService server-side, so add one endpoint to register Expo/FCM tokens alongside existing PushSubscription model.
- **Offline:** TanStack Query cache + optimistic habit ticks; queue mutations when offline (habit tracking must never feel blocked).

## 2. CRED-style design system (tokens)

CRED's language = deep charcoal, layered elevation, generous spacing, bold condensed display type, one neon accent, physical micro-interactions.

```ts
// theme/tokens.ts
colors: {
  bg:        '#0D0F12',   // near-black base
  surface1:  '#16191E',   // card
  surface2:  '#1E2228',   // raised card / sheet
  stroke:    '#2A2F36',   // 1px hairline borders
  text:      '#F2F3F5',
  textDim:   '#8A919C',
  accent:    '#6C5CE7',   // keep Life OS indigo, brightened for dark
  success:   '#3DDC97',
  danger:    '#FF6B6B',
  gold:      '#D4AF37',   // streaks / rewards, used sparingly
}
radius: { card: 20, sheet: 28, pill: 999 }
spacing: 4-pt grid; screens padded 20
type: {
  display: 'Space Grotesk 32/38 bold',   // greeting, big numbers
  title:   'Inter 20 semibold',
  body:    'Inter 15',
  label:   'Inter 11 caps, +8% letter-spacing',  // keeps your ALL-CAPS labels
}
elevation: soft shadow + slightly lighter surface (CRED fakes depth with tone, not big shadows)
motion: 250–350ms spring; scale 0.97 on press + light haptic; skeleton shimmer on load
```

Signature moves to steal from CRED: card stacks that parallax on scroll, number tickers that count up, full-bleed reward moments (streak milestones), and lots of restraint — one accent per screen.

## 3. Screen map (web → mobile)

| Web page | Mobile treatment |
|---|---|
| Dashboard/Today | Hero greeting + animated aura orb (Reanimated shader/gradient), metric ticker row, quick-action pill → bottom sheet |
| Habits | Card list with swipe-to-tick, streak flame counter, weekly ring |
| Journal + Reflections | Merged tab; morning/evening cards as a vertical stack |
| Treasury/Money | CRED's home turf — balance hero, spend cards, category bars; setup via one-time sheet |
| Aura, Lines, Reset, MindLab | Secondary screens behind Today (cards that push in) |
| Wrapped / Yearly Mirror | Full-screen story-style (swipe-up pages) — perfect CRED-style reward moment |
| Settings | Grouped list, dark |

## 4. Build phases

1. **Week 1 — Foundation:** Expo init, theme tokens, API client + auth flow, tab shell. Verify login against local Spring Boot.
2. **Week 2 — Core loop:** Today + Habits (tick, streaks, optimistic updates). This is the daily-use loop; polish it first.
3. **Week 3 — Money + Journal:** wallet setup sheet, expense add flow, reflections.
4. **Week 4 — Delight + ship:** aura orb animation, haptics, FCM push, empty states, then EAS Build → Play Store internal track.

## 5. Prerequisites / gotchas

- Deploy the backend somewhere reachable (currently localhost). Cheapest: Railway/Fly.io/Render + managed MySQL, or keep local + use your machine's LAN IP during dev.
- `jwt.secret` must be set in prod so tokens survive restarts (already env-driven — good).
- Rate-limit filter: confirm it keys by user, not IP, or mobile NAT will trip it.
- Keep DTOs stable — the mobile client will type against current JSON shapes.

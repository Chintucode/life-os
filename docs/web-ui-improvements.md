# Life OS — Web UI/UX Improvements

Direction: keep the web app light and minimal (decided 2026-07-10). Status updated after a full code read + implementation pass on 2026-07-10.

Note: the first version of this list was written from `docs/screenshots/` (a fresh, empty account). The code turned out to already handle several items — those are marked *already in app*.

## Implemented in this pass ✅

1. **Settings reachable on mobile.** The bottom bar CSS was built for 5 tabs but only 4 rendered, leaving Settings with no mobile entry point. Added a 5th "You" tab (`layout.js`); desktop keeps the gear icon. Removed the settings→dashboard highlight mapping so the right tab lights up.

2. **Fresh-account aura no longer reads as broken.** A new account showed `0% · 0% · 50%` and "Quiet." Now, with zero data, the metrics show "—", the vibe reads "Ready.", and the brief invites: "Tick your first habit and the orb wakes up." (`dashboard.js`)

3. **Money page form soup → collapsed summary.** The income/budget/savings editor was permanently expanded. Now: first run shows a "Set up your wallet · 30 seconds" card; once configured it collapses to a one-line summary (Income · Budget · Savings target) with an Edit button. Saving re-collapses it. (`treasury.js`)

4. **Perfect-day celebration.** Ticking the last remaining habit from the Today quick-log bar now fires the celebration overlay once per day. Streak (7/30/100/365) and debt-cleared celebrations already existed. (`dashboard.js`)

5. **Quick-log pill vs home indicator.** The floating pill sat at a fixed 72px; on phones with a home indicator it crowded the tab bar. Now `calc(64px + env(safe-area-inset-bottom))`, toast moved up to match. (`dashboard.js`)

6. **Accent threading.** Dashboard progress bars (pulse tiles, wallet daily bar, 90-day reset) now use the aurora gradient instead of flat white/black, matching the "Where it went" bars on Money. (`dashboard.js`)

7. **WCAG AA contrast.** `--text-tertiary` bumped: dark `#6e6e73→#8a8a8f` (~3.9:1→5.6:1 on #0a0a0a), light `#86868b→#6e6e73` (~3.4:1→4.9:1 on #f5f5f7). All eyebrows, metas, and tab labels benefit. (`styles.css`)

8. **Code health.** `ScrapperServices` → `ScraperService` (typo + convention). Added H2 test database + test properties so `mvn verify` runs without MySQL, 6 unit tests for `JwtUtil` (sign/validate/tamper/foreign-key/ephemeral-fallback), and a GitHub Actions workflow (`.github/workflows/ci.yml`) running `./mvnw -B verify` on every push and PR.

## Already in app (screenshots misled)

- **Personalized greeting** — uses the profile name once onboarded; "there" is only the pre-onboarding fallback.
- **Interactive orb** — tapping it opens the Aura page; there's also pull-to-refresh, haptics, and View Transitions.
- **Hidden pages** — Aura/Reset/Lines/Reflections are all surfaced as Today/Habits/Journal cards by design; bookmarks + mindlab routes were already removed as dead UI. ⌘K command palette covers the rest on desktop.
- **Dark theme** — full Dark/Light/Auto theme system already exists (`theme.js`).
- **Empty states** — wallet, memory, lines, and habit tiles all have real empty-state copy.

## Still worth doing later

- Controller-level integration tests (auth + habits) on top of the new H2 test setup.
- A visible ⌘K hint / search affordance on mobile (palette is desktop-only in practice).
- Route-level code-splitting: only `reset.js` is lazy-loaded today; `habits.js` (2,100 lines) and `journal.js` (1,400) load eagerly.
- Service-worker cache versioning review before each deploy (`sw.js`).

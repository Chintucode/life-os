/**
 * layout.js — Life OS Aurora Design System
 *
 * Desktop: glass top nav with pill dock + settings gear (right)
 * Mobile:  5-tab bottom bar — no "More", no hidden features
 *
 * Tab mapping — 4 primary destinations + Settings as the 5th mobile tab:
 *   Tab 1 — Today    → #/dashboard   icon: home
 *   Tab 2 — Habits   → #/habits      icon: track_changes
 *   Tab 3 — Journal  → #/journal     icon: book_2
 *   Tab 4 — Money    → #/treasury    icon: account_balance_wallet
 *   Tab 5 — You      → #/settings    icon: settings   (mobile bottom bar only)
 *
 * Settings:  gear icon in top-right on desktop; "You" tab in bottom bar on mobile
 * Lines:     sub-tab within Habits
 * Aura:      surfaced as a card on Today dashboard
 * Reset:     a "Day X of 90" card on Today (a program, not a daily tab)
 * Reflect:   Today / Month / Year reviews live as a strip atop Journal
 */

const PRIMARY_TABS = [
  { id: "dashboard", label: "Today",   icon: "home"                   },
  { id: "habits",    label: "Habits",  icon: "track_changes"          },
  { id: "journal",   label: "Journal", icon: "book_2"                 },
  { id: "treasury",  label: "Money",   icon: "account_balance_wallet" },
];

// Pages that should still render without the bottom tab bar
const BARE_ROUTES = new Set(["login", "onboarding", "yearly_mirror", "wrapped"]);

// Pages treated as sub-destinations of a primary tab
// (kept for backward compat — the route still works, tab stays highlighted)
const ROUTE_TO_TAB = {
  "lines":        "habits",
  "aura":         "dashboard",   // Aura surfaced as Today card; route still works
  "reflections":  "journal",     // Reflect strip lives atop Journal
  "wrapped":      "journal",     // Month in Review — a Reflect destination
  "reset":        "dashboard",   // 90-day program — reached from a Today card
  "yearly_mirror":"dashboard",
  // "settings" intentionally NOT mapped — it has its own 5th tab on mobile
  // and the gear icon on desktop; no primary tab should highlight for it.
};

export function renderLayout({ routeId, content }) {
  if (BARE_ROUTES.has(routeId)) return content;

  const activeTab = ROUTE_TO_TAB[routeId] || routeId;
  const isSettings = routeId === "settings";

  return `
    <div class="aurora-shell">

      <!-- ── Desktop glass nav (hidden on mobile via CSS) ── -->
      <header class="aurora-nav">
        <a href="#/dashboard" class="brand">Life OS</a>

        <nav class="dock" aria-label="Primary">
          ${PRIMARY_TABS.map(tab => {
            const active = tab.id === activeTab ? "is-active" : "";
            return `<a href="#/${tab.id}" class="${active}" data-nav-id="${tab.id}"
              style="font-size:13px;padding:8px 16px;">${tab.label}</a>`;
          }).join("")}
        </nav>

        <div style="display:flex;align-items:center;gap:8px;">
          <!-- Spotlight / command palette -->
          <button type="button" class="spotlight-trigger" data-action="command-open" aria-label="Search (⌘K)">
            <span class="material-symbols-outlined" style="font-size:16px;color:var(--text-tertiary);">search</span>
            <span>Search or capture</span>
            <span class="kbd">⌘K</span>
          </button>

          <!-- Settings — gear icon only, no nav slot wasted -->
          <a href="#/settings"
             class="nav-corner ${isSettings ? "is-active" : ""}"
             aria-label="Settings"
             title="Settings"
             data-nav-id="settings"
             style="display:flex;align-items:center;justify-content:center;
                    width:36px;height:36px;border-radius:10px;
                    background:${isSettings ? "var(--fill-10)" : "var(--fill-04)"};
                    border:1px solid var(--line-hairline);
                    color:${isSettings ? "var(--text-primary)" : "var(--text-secondary)"};
                    text-decoration:none;transition:all 0.2s var(--ease-out);">
            <span class="material-symbols-outlined"
                  style="font-size:18px;font-variation-settings:'FILL' 0,'wght' 300,'GRAD' 0,'opsz' 20;">
              settings
            </span>
          </a>
        </div>
      </header>

      <!-- ── Page content ── -->
      <main class="aurora-page aurora-page--has-bottom-nav">
        ${content}
      </main>

      <!-- ══════════════════════════════════════════════════════════
           MOBILE BOTTOM TAB BAR — 5 direct destinations, zero hidden pages
           ══════════════════════════════════════════════════════════ -->
      <nav class="bottom-tab-bar" aria-label="Primary navigation">

        ${PRIMARY_TABS.map(tab => {
          const isActive = tab.id === activeTab;
          return `
          <a href="#/${tab.id}"
             class="tab-item ${isActive ? "is-active" : ""}"
             data-nav-id="${tab.id}"
             aria-label="${tab.label}"
             aria-current="${isActive ? "page" : "false"}">
            <span class="tab-icon material-symbols-outlined">${tab.icon}</span>
            <span class="tab-label">${tab.label}</span>
          </a>`;
        }).join("")}

        <!-- 5th tab — Settings. Fills the CSS grid's 5th column; on desktop
             the gear in the top nav serves this purpose instead. -->
        <a href="#/settings"
           class="tab-item ${isSettings ? "is-active" : ""}"
           data-nav-id="settings"
           aria-label="Settings"
           aria-current="${isSettings ? "page" : "false"}">
          <span class="tab-icon material-symbols-outlined">settings</span>
          <span class="tab-label">You</span>
        </a>

      </nav>

    </div>
  `;
}

export function wireLayout() {
  // Desktop nav hover will-change hint
  document.addEventListener("mouseover", (e) => {
    if (!(e.target instanceof Element)) return;
    const link = e.target.closest("[data-nav-id]");
    if (link) link.style.willChange = "color";
  }, { passive: true });

  document.addEventListener("mouseleave", (e) => {
    if (!(e.target instanceof Element)) return;
    const link = e.target.closest("[data-nav-id]");
    if (link) link.style.willChange = "auto";
  }, { passive: true, capture: true });
}

import { isAuthed }                          from "./lib/auth.js";
import { parseHash }                          from "./lib/router.js";
import { renderLayout, wireLayout }           from "./components/layout.js";
import { initCommandPaletteOnce }             from "./components/commandPalette.js";
import { initBottomSheets, forceCloseAll }    from "./components/bottomSheet.js";
import { pages }                              from "./pages/index.js";
import { ensureHabitsLoaded }                 from "./lib/store.js";
import { startScheduler }                     from "./lib/reflections.js";
import { initTheme }                          from "./lib/theme.js";
import { hydrate as hydrateCloud, flush as flushCloud } from "./lib/cloudSync.js";

const appRoot = document.getElementById("app");
let renderSeq = 0;

// ── Haptic utility ──────────────────────────────────────────────────────────
// Mirrors Apple's UIImpactFeedbackGenerator via the Web Vibration API.
// Call lifeosHaptic("light") / "medium" / "success" from any page.
window.lifeosHaptic = (type = "light") => {
  if (!navigator.vibrate) return;
  const patterns = {
    light:   [8],
    medium:  [12],
    success: [10, 40, 10], // double-tap — matches iOS UIKit notification feedback
    error:   [20, 60, 20],
  };
  navigator.vibrate(patterns[type] || patterns.light);
};

// ── Pull-to-refresh ─────────────────────────────────────────────────────────
// Initialise after rendering Today and Habits pages.
// Injects a .ptr-indicator at the top of .aurora-page, listens for a
// downward pull of 72px while scrollTop === 0, then re-renders.
function initPullToRefresh(onRefresh) {
  const page = document.querySelector(".aurora-page");
  if (!page) return;

  // Inject indicator
  const indicator = document.createElement("div");
  indicator.className = "ptr-indicator";
  indicator.innerHTML = `<div class="ptr-orb"></div>`;
  page.prepend(indicator);

  let startY = 0;
  let pulling = false;
  const THRESHOLD = 72;

  page.addEventListener("touchstart", (e) => {
    if (page.scrollTop === 0) {
      startY = e.touches[0].clientY;
      pulling = true;
    }
  }, { passive: true });

  page.addEventListener("touchmove", (e) => {
    if (!pulling) return;
    const delta = e.touches[0].clientY - startY;
    if (delta > 0 && page.scrollTop === 0) {
      indicator.classList.toggle("ptr-visible", delta > 20);
    }
  }, { passive: true });

  page.addEventListener("touchend", async (e) => {
    if (!pulling) return;
    pulling = false;
    const delta = e.changedTouches[0].clientY - startY;
    if (delta >= THRESHOLD && page.scrollTop === 0) {
      const orb = indicator.querySelector(".ptr-orb");
      orb?.classList.add("ptr-spinning");
      indicator.classList.add("ptr-releasing");
      window.lifeosHaptic("light");
      await onRefresh();
      // Fade out
      indicator.classList.remove("ptr-visible", "ptr-releasing");
      orb?.classList.remove("ptr-spinning");
    } else {
      indicator.classList.remove("ptr-visible");
    }
  }, { passive: true });
}

// ── Offline indicator ───────────────────────────────────────────────────────
// Mounts once. Shows a slim banner at the top when offline, hides when back.
// Uses navigator.onLine + online/offline events. No dependencies.
(function initOfflineBanner() {
  const BANNER_ID = "lifeos-offline-banner";

  function mountBanner() {
    if (document.getElementById(BANNER_ID)) return;
    const el = document.createElement("div");
    el.id = BANNER_ID;
    el.setAttribute("aria-live", "polite");
    el.style.cssText = [
      "position:fixed", "top:0", "left:0", "right:0", "z-index:9999",
      "background:rgba(14,14,16,0.97)", "border-bottom:1px solid rgba(255,255,255,0.08)",
      "backdrop-filter:blur(16px)", "-webkit-backdrop-filter:blur(16px)",
      "padding:8px 20px", "display:flex", "align-items:center", "justify-content:center",
      "gap:8px", "font-size:13px", "color:rgba(251,191,36,0.9)",
      "font-family:inherit", "letter-spacing:0.01em",
      "transform:translateY(-100%)", "transition:transform 0.25s cubic-bezier(0.16,1,0.3,1)",
      "pointer-events:none",
    ].join(";");
    el.innerHTML = `<span style="font-size:15px;">⚠</span> Offline · logging and AI features paused`;
    document.body.prepend(el);
    return el;
  }

  function update() {
    const el = document.getElementById(BANNER_ID) || mountBanner();
    if (!el) return;
    if (navigator.onLine) {
      el.style.transform = "translateY(-100%)";
    } else {
      el.style.transform = "translateY(0)";
      // Shift aurora-nav down so banner doesn't cover it
      const nav = document.querySelector(".aurora-nav");
      if (nav) nav.style.top = el.offsetHeight + "px";
    }
    // Reset nav top when back online
    if (navigator.onLine) {
      const nav = document.querySelector(".aurora-nav");
      if (nav) nav.style.top = "";
    }
  }

  window.addEventListener("online",  update);
  window.addEventListener("offline", update);
  // Check immediately after DOM is ready
  document.addEventListener("DOMContentLoaded", () => { mountBanner(); update(); });
  // Also check after first render (nav may not exist yet at script parse time)
  setTimeout(update, 500);
})();

// ── Stamp signup date on first authed visit ─────────────────────────────
function stampSignupDate() {
  if (!isAuthed()) return;
  if (localStorage.getItem("lifeos_signup_date")) return;
  localStorage.setItem("lifeos_signup_date", new Date().toISOString());
}

// ── Yearly mirror auto-banner ───────────────────────────────────────────
function checkAnniversary() {
  if (!isAuthed()) return;
  const signup = localStorage.getItem("lifeos_signup_date");
  if (!signup) return;
  const signupDate = new Date(signup);
  const today = new Date();
  const ageMs = today.getTime() - signupDate.getTime();
  if (ageMs < 365 * 86400000) return;
  const isAnniversary =
    today.getMonth() === signupDate.getMonth() &&
    today.getDate()  === signupDate.getDate();
  if (!isAnniversary) return;
  const flagKey = `lifeos_yearly_seen_${today.getFullYear()}`;
  if (localStorage.getItem(flagKey)) return;
  localStorage.setItem(flagKey, "1");
  setTimeout(() => { location.hash = "#/yearly_mirror"; }, 600);
}

let lastRenderedId = null;

async function renderApp({ hydrate = false, animate = false } = {}) {
  // ── Step 1: force-dismiss any open sheet / backdrop from the previous page.
  // This fixes the "blurry/dark screen" bug where the backdrop gets orphaned
  // on document.body when the user navigates while a sheet was open.
  forceCloseAll();

  const seq = ++renderSeq;
  if (!appRoot) return;

  const { id, params } = parseHash();
  const authed = isAuthed();

  if (!authed && id !== "login") { location.hash = "#/login";     return; }
  if (authed  && id === "login") { location.hash = "#/dashboard"; return; }

  if (authed) stampSignupDate();

  // ── Step 2: kick off habit pre-load but DON'T await it before rendering.
  // Awaiting here caused a race condition: startScheduler() dispatches
  // "lifeos:state" which bumps renderSeq, making this render abort with a
  // blank page. Pages load their own data in afterRender anyway.
  if (hydrate && authed) {
    ensureHabitsLoaded(); // fire-and-forget — no await, no seq check
  }

  let pageDef = pages[id] || pages.dashboard;
  try {
    if (typeof pageDef === "function") pageDef = await pageDef();
  } catch (err) {
    appRoot.innerHTML = renderLayout({ routeId: id, content: `<div style="padding:40px;color:var(--danger)">Failed to load page module: ${err.message}</div>` });
    console.error("Page module load error:", err);
    return;
  }

  let pageHtml;
  try {
    pageHtml = pageDef.render({ params });
  } catch (err) {
    appRoot.innerHTML = renderLayout({ routeId: id, content: `<div style="padding:40px;color:var(--danger)">render() error: ${err.message}</div>` });
    console.error("Page render error:", err);
    return;
  }

  // Commit the new DOM. On a genuine route change we wrap the swap in a
  // View Transition for a soft cross-fade — but never on in-page state
  // re-renders (would flash) or when the user prefers reduced motion.
  const commit = () => {
    // Remove any persistent body-level widgets from the previous page
    // (e.g. the quick-log bar from dashboard.js which appends to document.body)
    document.getElementById("ql-root")?.remove();
    appRoot.innerHTML = renderLayout({ routeId: id, content: pageHtml });
  };

  const routeChanged = id !== lastRenderedId;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // `committed` resolves only AFTER the new DOM is in place. With a View
  // Transition the commit runs on the next frame, so afterRender MUST wait
  // for it — otherwise it queries a not-yet-rendered page and silently fails
  // to wire event handlers (this broke the login form).
  let committed;
  if (animate && routeChanged && !reduceMotion && document.startViewTransition) {
    committed = document.startViewTransition(commit).updateCallbackDone;
  } else {
    commit();
    committed = Promise.resolve();
  }
  lastRenderedId = id;

  // Catch silent async crashes in afterRender — show visible error on screen
  if (pageDef.afterRender) {
    committed
      .then(() => pageDef.afterRender({ params }))
      .then(() => {
        // Pull-to-refresh on data-heavy pages (mobile only)
        if ((id === "dashboard" || id === "habits") && window.matchMedia("(pointer: coarse)").matches) {
          initPullToRefresh(() => pageDef.afterRender({ params }));
        }
      })
      .catch(err => {
        console.error(`[afterRender:${id}]`, err);
        const errBanner = document.createElement("div");
        errBanner.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:9999;background:#fb7185;color:#0a0a0a;padding:12px 16px;font-size:13px;font-family:inherit;";
        errBanner.textContent = `Page error (${id}): ${err.message}`;
        document.body.appendChild(errBanner);
        setTimeout(() => errBanner.remove(), 8000);
      });
  }

  document.documentElement.dataset.lifeosReady = "1";

  if (authed && id !== "yearly_mirror") checkAnniversary();
}

async function onRouteChange() { await renderApp({ hydrate: true,  animate: true  }); }
function  onStateChange()      { void renderApp({ hydrate: false, animate: false }); }

initTheme(); // apply Dark/Light/Auto before first paint
wireLayout();
initCommandPaletteOnce();
initBottomSheets(); // bottom sheet drag-to-dismiss engine

if (isAuthed()) {
  startScheduler();
  // Pull the cloud copy of the life record (aura/lines/reflections/body) and
  // re-render if the merge changed anything locally.
  hydrateCloud().then(changed => {
    if (changed) window.dispatchEvent(new Event("lifeos:state"));
  });
  // Best-effort flush of pending writes when the tab goes away.
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushCloud();
  });
}

window.addEventListener("hashchange",   onRouteChange);
window.addEventListener("lifeos:state", onStateChange);

onRouteChange();

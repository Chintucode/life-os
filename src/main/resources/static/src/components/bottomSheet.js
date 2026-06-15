/**
 * bottomSheet.js — Life OS Aurora Design System
 * Drag-to-dismiss bottom sheet engine.
 *
 * API:
 *   initBottomSheets()          — call once on app start
 *   openSheet(sheetId)          — open a sheet by DOM id
 *   closeSheet(sheetId)         — close a specific sheet
 *   closeActiveSheet()          — close whatever is open
 *
 * Sheets must have class="bottom-sheet" and an id.
 * The lifeos-overlay[data-open] system is bridged automatically —
 * any element with data-open="true" that contains a .sheet-inner
 * will be managed by this engine.
 */

let _backdrop = null;
let _activeSheet = null;
let _dragStartY = 0;
let _dragCurrentY = 0;
let _isDragging = false;
const _DISMISS_THRESHOLD = 120; // px dragged down to dismiss

// ─────────────────────────────────────────────────────────────────────────────
// INIT
// ─────────────────────────────────────────────────────────────────────────────

export function initBottomSheets() {
  // Create single shared backdrop
  _backdrop = document.createElement("div");
  _backdrop.className = "sheet-backdrop";
  _backdrop.setAttribute("aria-hidden", "true");
  document.body.appendChild(_backdrop);
  _backdrop.addEventListener("click", closeActiveSheet);

  // Drag-to-dismiss (handle bar + header only)
  document.addEventListener("touchstart", _onTouchStart, { passive: true });
  document.addEventListener("touchmove",  _onTouchMove,  { passive: false });
  document.addEventListener("touchend",   _onTouchEnd,   { passive: true });

  // Keyboard dismiss
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeActiveSheet();
  });

  // Bridge: intercept the old data-open="true" attribute pattern
  // so existing page code continues to work without changes.
  _bridgeLegacyOverlays();
}

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC API
// ─────────────────────────────────────────────────────────────────────────────

export function openSheet(sheetId) {
  const sheet = document.getElementById(sheetId);
  if (!sheet) { console.warn(`[bottomSheet] No element with id="${sheetId}"`); return; }

  if (_activeSheet && _activeSheet !== sheet) {
    _closeImmediate(_activeSheet);
  }

  _activeSheet = sheet;
  sheet.classList.add("is-open");
  sheet.removeAttribute("aria-hidden");
  sheet.removeAttribute("inert");
  _backdrop.classList.add("is-open");
  document.body.style.overflow = "hidden";

  // Focus first interactive element after animation
  requestAnimationFrame(() => {
    setTimeout(() => {
      const focusable = sheet.querySelector(
        'input:not([disabled]), button:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      focusable?.focus({ preventScroll: true });
    }, 380);
  });
}

export function closeActiveSheet() {
  if (!_activeSheet) return;
  _closeAnimated(_activeSheet);
}

export function closeSheet(sheetId) {
  const sheet = document.getElementById(sheetId);
  if (!sheet) return;
  _closeAnimated(sheet);
}

/**
 * forceCloseAll() — instant, no-animation reset.
 * Call at the start of every page navigation to guarantee a clean slate.
 * Fixes: backdrop stuck on screen after navigating while a sheet was open.
 */
export function forceCloseAll() {
  // Kill backdrop immediately
  if (_backdrop) {
    _backdrop.classList.remove("is-open");
    _backdrop.style.opacity = "";
  }
  // Kill active sheet immediately (may be detached if page just re-rendered)
  if (_activeSheet) {
    _activeSheet.classList.remove("is-open", "is-closing");
    _activeSheet.style.transform = "";
    _activeSheet.style.transition = "";
    _activeSheet = null;
  }
  // Restore scroll
  document.body.style.overflow = "";

  // Also clean up any .bottom-sheet / .lifeos-overlay still marked open in DOM
  document.querySelectorAll(".bottom-sheet.is-open, .bottom-sheet.is-closing").forEach(el => {
    el.classList.remove("is-open", "is-closing");
    el.style.transform = "";
  });
  document.querySelectorAll('.lifeos-overlay[data-open="true"]').forEach(el => {
    if (el.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    el.setAttribute("data-open", "false");
    el.setAttribute("inert", "");
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// INTERNAL — open / close
// ─────────────────────────────────────────────────────────────────────────────

function _closeAnimated(sheet) {
  // Move focus out before marking the sheet inert / hidden,
  // otherwise the browser blocks aria-hidden on a focused descendant.
  if (sheet.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  sheet.classList.add("is-closing");
  sheet.setAttribute("inert", "");
  _backdrop.classList.remove("is-open");
  document.body.style.overflow = "";

  // Also reset any inline transform left by drag
  sheet.style.transform = "";

  const cleanup = () => {
    sheet.classList.remove("is-open", "is-closing");
    if (_activeSheet === sheet) _activeSheet = null;
    if (sheet.hasAttribute("data-open")) {
      sheet.setAttribute("data-open", "false");
    }
  };

  // Listen for transitionend on the sheet itself OR its inner wrapper
  // (desktop centered dialog transitions on > div, not the overlay).
  let fired = false;
  const onEnd = () => { if (fired) return; fired = true; cleanup(); };
  sheet.addEventListener("transitionend", onEnd, { once: true });
  sheet.firstElementChild?.addEventListener("transitionend", onEnd, { once: true });
  // Fallback in case neither fires (display:none parent, etc.)
  setTimeout(onEnd, 420);
}

function _closeImmediate(sheet) {
  if (sheet.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  sheet.classList.remove("is-open", "is-closing");
  sheet.setAttribute("inert", "");
  sheet.style.transform = "";
  if (sheet.hasAttribute("data-open")) {
    sheet.setAttribute("data-open", "false");
  }
  if (_activeSheet === sheet) _activeSheet = null;
}

// ─────────────────────────────────────────────────────────────────────────────
// DRAG TO DISMISS
// ─────────────────────────────────────────────────────────────────────────────

function _onTouchStart(e) {
  if (!_activeSheet) return;
  const handle = e.target.closest(".sheet-handle, .sheet-header");
  if (!handle) return;

  _isDragging = true;
  _dragStartY = e.touches[0].clientY;
  _dragCurrentY = 0;

  // Disable CSS transition while dragging
  _activeSheet.style.transition = "none";
}

function _onTouchMove(e) {
  if (!_isDragging || !_activeSheet) return;

  const delta = e.touches[0].clientY - _dragStartY;
  if (delta <= 0) return; // block upward drag

  _dragCurrentY = delta;
  _activeSheet.style.transform = `translateY(${delta}px)`;

  // Dim backdrop proportionally
  const progress = Math.min(delta / 300, 1);
  _backdrop.style.opacity = String(1 - progress * 0.85);

  e.preventDefault(); // prevent page scroll while dragging sheet
}

function _onTouchEnd() {
  if (!_isDragging || !_activeSheet) return;
  _isDragging = false;

  // Restore CSS transition
  _activeSheet.style.transition = "";
  _backdrop.style.opacity = "";

  if (_dragCurrentY > _DISMISS_THRESHOLD) {
    closeActiveSheet();
  } else {
    // Snap back to open position
    _activeSheet.style.transform = "translateY(0)";
  }
  _dragCurrentY = 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// BRIDGE — .bottom-sheet[data-open] system
// Watches for setAttribute("data-open", "true") calls via MutationObserver
// so page JS can open/close true bottom sheets declaratively.
//
// NOTE: .lifeos-overlay dialogs are deliberately NOT bridged. They are
// self-managed by their own page JS (data-open toggling) and styled as
// centered dialogs / bottom sheets entirely via CSS [data-open] selectors.
// Bridging them here used to raise the shared .sheet-backdrop on top of the
// dialog, whose click handler (closeActiveSheet) then dismissed the dialog on
// the very next tap — causing add-habit/workout/junk/etc. modals to close
// immediately on open.
// ─────────────────────────────────────────────────────────────────────────────

function _bridgeLegacyOverlays() {
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type !== "attributes" || mutation.attributeName !== "data-open") continue;
      const el = mutation.target;
      if (!el.classList.contains("bottom-sheet")) continue;

      if (el.getAttribute("data-open") === "true") {
        openSheet(el.id);
      } else {
        closeSheet(el.id);
      }
    }
  });

  // Observe all existing bottom sheets
  document.querySelectorAll(".bottom-sheet").forEach((el) => {
    if (el.id) observer.observe(el, { attributes: true });
  });

  // Also observe future bottom sheets injected into DOM
  const domObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      mutation.addedNodes.forEach((node) => {
        if (!(node instanceof Element)) return;
        const sheets = [
          ...node.querySelectorAll(".bottom-sheet[id]"),
          ...(node.matches?.(".bottom-sheet[id]") ? [node] : []),
        ];
        sheets.forEach((el) => observer.observe(el, { attributes: true }));
      });
    }
  });
  domObserver.observe(document.body, { childList: true, subtree: true });
}

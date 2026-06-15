// promptModal.js — app-native replacements for the browser's prompt()/confirm().
// askAmount() → a styled ₹ number entry; confirmAction() → a styled yes/no.
// Both are promise-based and theme-aware. Used by the Money page (and reusable
// anywhere we'd otherwise drop into an ugly Chrome dialog).

let _injected = false;
function injectStyles() {
  if (_injected) return; _injected = true;
  const css = `
    .lpm-overlay {
      position: fixed; inset: 0; z-index: 100000;
      display: flex; align-items: center; justify-content: center; padding: 24px;
      background: rgba(0,0,0,0.5);
      backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
      opacity: 0; transition: opacity 0.2s var(--ease-out);
    }
    .lpm-overlay.open { opacity: 1; }
    .lpm-card {
      width: 100%; max-width: 360px; background: var(--bg-elev-2);
      border: 1px solid var(--line-soft); border-radius: var(--r-lg); padding: 24px;
      box-shadow: 0 24px 70px rgba(0,0,0,0.45);
      transform: translateY(12px) scale(0.98); transition: transform 0.26s var(--ease-out);
    }
    .lpm-overlay.open .lpm-card { transform: none; }
    .lpm-title { font-size: 17px; font-weight: 600; color: var(--text-primary); margin-bottom: 6px; }
    .lpm-msg { font-size: 13px; color: var(--text-secondary); line-height: 1.55; margin-bottom: 18px; }
    .lpm-input-wrap {
      display: flex; align-items: center; gap: 8px;
      background: var(--fill-04); border: 1px solid var(--line-soft); border-radius: 14px;
      padding: 14px 16px; margin-bottom: 20px;
    }
    .lpm-input-wrap:focus-within { border-color: var(--aurora-2); }
    .lpm-prefix { font-size: 22px; color: var(--text-tertiary); }
    .lpm-input {
      flex: 1; min-width: 0; background: transparent; border: none; outline: none;
      color: var(--text-primary); font-size: 24px; font-weight: 600; font-family: inherit;
    }
    .lpm-actions { display: flex; gap: 10px; }
    .lpm-btn {
      flex: 1; padding: 12px; border-radius: 12px; font-size: 14px; font-weight: 600;
      font-family: inherit; cursor: pointer; border: none; transition: opacity 0.15s, background 0.15s;
    }
    .lpm-cancel { background: var(--fill-06); color: var(--text-secondary); }
    .lpm-cancel:hover { background: var(--fill-10); color: var(--text-primary); }
    .lpm-confirm { background: var(--text-primary); color: var(--bg-canvas); }
    .lpm-confirm:hover { opacity: 0.9; }
    .lpm-confirm.danger { background: var(--danger); color: #fff; }
  `;
  const tag = document.createElement("style");
  tag.id = "lpm-styles"; tag.textContent = css;
  document.head.appendChild(tag);
}

function esc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function openOverlay(inner) {
  injectStyles();
  const root = document.createElement("div");
  root.className = "lpm-overlay";
  root.innerHTML = `<div class="lpm-card">${inner}</div>`;
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add("open"));
  return root;
}
function closeOverlay(root) {
  root.classList.remove("open");
  setTimeout(() => root.remove(), 220);
}

/** Styled ₹ amount entry. Resolves to a positive Number, or null on cancel. */
export function askAmount({ title = "Amount", message = "", prefix = "₹", value = "", confirmLabel = "Confirm" } = {}) {
  return new Promise((resolve) => {
    const root = openOverlay(`
      <div class="lpm-title">${esc(title)}</div>
      ${message ? `<div class="lpm-msg">${esc(message)}</div>` : ""}
      <div class="lpm-input-wrap">
        <span class="lpm-prefix">${esc(prefix)}</span>
        <input class="lpm-input" type="number" inputmode="decimal" min="0" step="1"
               value="${esc(String(value))}" placeholder="0">
      </div>
      <div class="lpm-actions">
        <button class="lpm-btn lpm-cancel" type="button">Cancel</button>
        <button class="lpm-btn lpm-confirm" type="button">${esc(confirmLabel)}</button>
      </div>
    `);
    const input = root.querySelector(".lpm-input");
    setTimeout(() => { input.focus(); input.select(); }, 60);

    const done = (val) => { closeOverlay(root); document.removeEventListener("keydown", onKey); resolve(val); };
    const submit = () => { const n = Number(input.value); done(n > 0 ? n : null); };
    const onKey = (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } if (e.key === "Escape") done(null); };

    root.querySelector(".lpm-confirm").onclick = submit;
    root.querySelector(".lpm-cancel").onclick = () => done(null);
    root.addEventListener("click", (e) => { if (e.target === root) done(null); });
    document.addEventListener("keydown", onKey);
  });
}

/** Styled confirm. Resolves true/false. */
export function confirmAction({ title = "Are you sure?", message = "", confirmLabel = "Confirm", danger = false } = {}) {
  return new Promise((resolve) => {
    const root = openOverlay(`
      <div class="lpm-title">${esc(title)}</div>
      ${message ? `<div class="lpm-msg">${esc(message)}</div>` : ""}
      <div class="lpm-actions">
        <button class="lpm-btn lpm-cancel" type="button">Cancel</button>
        <button class="lpm-btn lpm-confirm ${danger ? "danger" : ""}" type="button">${esc(confirmLabel)}</button>
      </div>
    `);
    const done = (val) => { closeOverlay(root); document.removeEventListener("keydown", onKey); resolve(val); };
    const onKey = (e) => { if (e.key === "Escape") done(false); if (e.key === "Enter") done(true); };

    root.querySelector(".lpm-confirm").onclick = () => done(true);
    root.querySelector(".lpm-cancel").onclick = () => done(false);
    root.addEventListener("click", (e) => { if (e.target === root) done(false); });
    setTimeout(() => root.querySelector(".lpm-confirm").focus(), 60);
    document.addEventListener("keydown", onKey);
  });
}

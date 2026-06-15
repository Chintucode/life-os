// src/components/undoToast.js

const activeToasts = new Map();

// ✨ Upgraded to accept EITHER an object OR a plain string
export function showUndoToast(options) {
  let message, undo, confirm, duration = 5000;

  if (typeof options === "string") {
    message = options;
  } else {
    ({ message, undo, confirm, duration = 5000 } = options);
  }

  // Prevent empty/undefined toasts from rendering
  if (!message || message === "undefined") return;

  const id = Date.now() + Math.random();

  // Create toast element
  const toast = document.createElement("div");
  toast.className = "undo-toast";

  // Added conditional UNDO button and a permanent X (close) button
  toast.innerHTML = `
    <span class="undo-message">${message}</span>
    ${undo ? `<button class="undo-btn" type="button" data-action="undo" style="margin-left: 10px; color: #38bdf8; font-weight: bold; cursor: pointer; background: none; border: none;">UNDO</button>` : ``}
    <button class="close-btn" type="button" data-action="close" style="margin-left: 10px; color: #919191; cursor: pointer; background: none; border: none; font-size: 12px;">✕</button>
    <div class="undo-progress"></div>
  `;

  // Position: stack from bottom-right
  const bottomOffset = activeToasts.size * 70;
  toast.style.bottom = `${20 + bottomOffset}px`;

  document.body.appendChild(toast);
  activeToasts.set(id, { el: toast, confirm, undo });

  // Animate in next frame so CSS transition works
  requestAnimationFrame(() => toast.classList.add("show"));

  // Auto-confirm (permanently delete) after duration
  const timer = setTimeout(() => {
    confirmAction(id);
  }, duration);

  // Handle undo click (Only fires if button exists)
  const undoBtn = toast.querySelector("[data-action='undo']");
  if (undoBtn) {
    undoBtn.addEventListener("click", () => {
      clearTimeout(timer);
      undoAction(id);
    });
  }

  // Handle X close click
  toast.querySelector("[data-action='close']").addEventListener("click", () => {
    clearTimeout(timer);
    dismissToast(id, "closed");
  });

  // Progress bar animation
  const progress = toast.querySelector(".undo-progress");
  if (progress) {
    progress.style.animation = `undoProgress ${duration}ms linear forwards`;
  }
}

function undoAction(id) {
  const toast = activeToasts.get(id);
  if (!toast) return;

  // ✨ THE FIX: Check if 'undo' is actually a function before calling it!
  if (typeof toast.undo === 'function') {
    toast.undo();
  }

  dismissToast(id, "undone");
}

function confirmAction(id) {
  const toast = activeToasts.get(id);
  if (!toast) return;

  if (typeof toast.confirm === 'function') {
    toast.confirm();
  }

  dismissToast(id, "confirmed");
}

function dismissToast(id, reason) {
  const toast = activeToasts.get(id);
  if (!toast) return;

  toast.el.classList.remove("show");
  // Safely fallback to sliding out right if it's just "closed"
  toast.el.classList.add(reason === "undone" ? "slide-out-left" : "slide-out-right");

  setTimeout(() => {
    toast.el.remove();
    activeToasts.delete(id);
    repositionToasts();
  }, 350);
}

function repositionToasts() {
  let offset = 0;
  activeToasts.forEach(({ el }) => {
    el.style.bottom = `${20 + offset}px`;
    offset += 70;
  });
}
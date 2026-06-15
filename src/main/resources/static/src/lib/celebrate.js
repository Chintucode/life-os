// celebrate.js — the rare full-screen moment.
//
// Apple celebrates the milestone, not the action (Activity rings close once a
// day, not every step). So this fires sparingly: a streak crossing 7/30/100/365,
// a debt hitting zero, Day 90 of a reset. Each fires ONCE — maybeCelebrate()
// guards on a localStorage flag so re-renders never repeat it.
//
// Visual: backdrop blur → orb blooms from nothing with a light ring → the
// number/word rises → one line of copy → "tap to continue". Plus a success
// haptic. Respects prefers-reduced-motion (cuts straight to the resting state).

let _stylesInjected = false;

function injectStyles() {
  if (_stylesInjected) return;
  _stylesInjected = true;
  const css = `
    #cel-root {
      position: fixed; inset: 0; z-index: 100000;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      text-align: center; padding: 32px;
      background: var(--bg-glass-strong);
      backdrop-filter: blur(36px) saturate(1.4); -webkit-backdrop-filter: blur(36px) saturate(1.4);
      animation: cel-bg 0.5s var(--ease-out) both;
      cursor: pointer;
    }
    @keyframes cel-bg { from { opacity: 0; } to { opacity: 1; } }
    #cel-root.closing { animation: cel-bg 0.32s var(--ease-out) reverse both; }

    .cel-orb-wrap { position: relative; width: 200px; height: 200px; margin-bottom: 44px; }
    .cel-orb {
      position: absolute; inset: 0; border-radius: 50%;
      background: radial-gradient(circle at 32% 28%,
        var(--orb-1, #c4b5fd) 0%, var(--orb-2, #818cf8) 25%,
        var(--orb-3, #4338ca) 55%, var(--orb-4, #1e1b4b) 85%);
      box-shadow: 0 0 90px var(--orb-glow, rgba(129,140,248,0.5)),
                  inset -22px -26px 48px rgba(0,0,0,0.5);
      animation: cel-bloom 1s var(--ease-out) both;
    }
    @keyframes cel-bloom {
      0%   { transform: scale(0.2); opacity: 0; }
      60%  { transform: scale(1.08); opacity: 1; }
      100% { transform: scale(1); opacity: 1; }
    }
    .cel-ring {
      position: absolute; inset: -10px; border-radius: 50%;
      border: 1.5px solid var(--aurora-2);
      animation: cel-ring 1.4s var(--ease-out) 0.2s both;
    }
    @keyframes cel-ring {
      0%   { transform: scale(0.8); opacity: 0; }
      30%  { opacity: 0.6; }
      100% { transform: scale(1.9); opacity: 0; }
    }
    .cel-eyebrow {
      font-size: 12px; letter-spacing: 0.22em; text-transform: uppercase;
      color: var(--aurora-1); font-weight: 600; margin-bottom: 16px;
      animation: cel-rise 0.6s var(--ease-out) 0.5s both;
    }
    .cel-big {
      font-size: clamp(56px, 11vw, 104px); font-weight: 600; letter-spacing: -0.035em;
      line-height: 0.95; color: var(--text-primary); margin-bottom: 18px;
      animation: cel-rise 0.7s var(--ease-out) 0.6s both;
    }
    .cel-line {
      font-size: 18px; color: var(--text-secondary); max-width: 380px; line-height: 1.5;
      animation: cel-rise 0.7s var(--ease-out) 0.72s both;
    }
    .cel-hint {
      position: fixed; bottom: 48px; left: 0; right: 0; text-align: center;
      font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase;
      color: var(--text-quaternary);
      animation: cel-rise 0.6s var(--ease-out) 1.1s both;
    }
    @keyframes cel-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }

    @media (prefers-reduced-motion: reduce) {
      .cel-orb, .cel-ring, .cel-eyebrow, .cel-big, .cel-line, .cel-hint { animation: none !important; }
      .cel-ring { display: none; }
    }
  `;
  const tag = document.createElement("style");
  tag.id = "cel-styles";
  tag.textContent = css;
  document.head.appendChild(tag);
}

/** Show the moment. Resolves when dismissed. */
export function celebrate({ eyebrow = "", big = "", line = "" } = {}) {
  return new Promise((resolve) => {
    injectStyles();
    document.getElementById("cel-root")?.remove();

    const root = document.createElement("div");
    root.id = "cel-root";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", `${eyebrow} ${big}`.trim());
    root.innerHTML = `
      <div class="cel-orb-wrap">
        <span class="cel-ring"></span>
        <span class="cel-orb"></span>
      </div>
      ${eyebrow ? `<div class="cel-eyebrow">${eyebrow}</div>` : ""}
      <div class="cel-big">${big}</div>
      ${line ? `<div class="cel-line">${line}</div>` : ""}
      <div class="cel-hint">Tap to continue</div>
    `;
    document.body.appendChild(root);
    window.lifeosHaptic?.("success");

    const close = () => {
      root.classList.add("closing");
      setTimeout(() => { root.remove(); resolve(); }, 320);
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (e) => { if (e.key === "Escape" || e.key === "Enter") close(); };
    // Ignore the click that may have triggered this; arm after a tick.
    setTimeout(() => root.addEventListener("click", close, { once: true }), 400);
    document.addEventListener("keydown", onKey);
  });
}

// ── One-time gate ────────────────────────────────────────────────────
// key is a stable id ("streak_30", "debt_d_123", "reset90"). Returns true
// if it celebrated (first time), false if already seen.
export function maybeCelebrate(key, opts) {
  const flag = `lifeos_cel_${key}`;
  if (localStorage.getItem(flag)) return false;
  localStorage.setItem(flag, new Date().toISOString());
  celebrate(opts);
  return true;
}

// ── Domain helpers ───────────────────────────────────────────────────
const STREAK_TIERS = {
  7:   { line: "One week unbroken. The habit is taking root." },
  30:  { line: "Thirty days. You don't have the habit — the habit has you." },
  100: { line: "One hundred days. This is simply who you are now." },
  365: { line: "A full year. Quietly, you became a different person." },
};

/** Call with the current max streak across habits. Fires when a tier is first hit. */
export function celebrateStreak(maxStreak) {
  const tiers = [365, 100, 30, 7];
  for (const t of tiers) {
    if (maxStreak >= t) {
      maybeCelebrate(`streak_${t}`, {
        eyebrow: "Streak",
        big: `${t}<span style="font-size:0.4em;color:var(--text-tertiary);font-weight:500;"> days</span>`,
        line: STREAK_TIERS[t].line,
      });
      break; // only the highest newly-reached tier
    }
  }
}

export function celebrateDebtCleared(debt) {
  maybeCelebrate(`debt_${debt.id}`, {
    eyebrow: debt.type === "Receivable" ? "Settled" : "Cleared",
    big: "₹0",
    line: `${debt.label || debt.lender || "That debt"} is fully ${debt.type === "Receivable" ? "settled" : "paid off"}. One weight gone.`,
  });
}

export function celebrateReset90() {
  maybeCelebrate("reset90", {
    eyebrow: "90 days",
    big: "Done.",
    line: "You set out to rebuild yourself — and you did. Now plan the next 90.",
  });
}

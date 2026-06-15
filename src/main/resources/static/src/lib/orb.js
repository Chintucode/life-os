/**
 * Reactive Orb — drives orb appearance from Aura scores.
 *
 * Sets CSS variables on :root so any .orb element on the page
 * automatically reflects the user's current state. Smoothly
 * transitions between presets when called repeatedly.
 *
 * Usage:
 *   import { applyAura, vibeFromScores } from "../lib/orb.js";
 *   applyAura({ dis: 87, min: 62, int: 74 });
 *   const { word, brief } = vibeFromScores({ dis, min, int });
 */

const PRESETS = {
  // Score >= 80 — warm, alive
  radiant: {
    o1: "#fde68a", o2: "#34d399", o3: "#0d9488", o4: "#022c22",
    glow: "rgba(52,211,153,0.40)", glowSoft: "rgba(253,230,138,0.20)",
    breatheDur: "4.2s",
    word: "Radiant.",
    brief: "Discipline up, distractions down. A great day.",
  },
  // Score >= 65 — the brand default
  focused: {
    o1: "#c4b5fd", o2: "#818cf8", o3: "#4338ca", o4: "#1e1b4b",
    glow: "rgba(129,140,248,0.35)", glowSoft: "rgba(167,139,250,0.18)",
    breatheDur: "4.5s",
    word: "Focused.",
    brief: "The shape of a productive day.",
  },
  // Score >= 45 — cooler, slower
  steady: {
    o1: "#a5b4fc", o2: "#6366f1", o3: "#312e81", o4: "#0c0a1f",
    glow: "rgba(99,102,241,0.28)", glowSoft: "rgba(165,180,252,0.14)",
    breatheDur: "5.5s",
    word: "Steady.",
    brief: "Holding steady. Small wins compound.",
  },
  // Score >= 25 — muted
  drifting: {
    o1: "#cbd5e1", o2: "#64748b", o3: "#1e293b", o4: "#0a0a0a",
    glow: "rgba(100,116,139,0.18)", glowSoft: "rgba(148,163,184,0.08)",
    breatheDur: "7s",
    word: "Drifting.",
    brief: "Reset gently. One small win starts the climb.",
  },
  // Score < 25 — almost still
  quiet: {
    o1: "#737373", o2: "#525252", o3: "#262626", o4: "#0a0a0a",
    glow: "rgba(115,115,115,0.12)", glowSoft: "rgba(82,82,82,0.05)",
    breatheDur: "8.5s",
    word: "Quiet.",
    brief: "Begin. The system is ready when you are.",
  },
};

export function presetForScores({ dis = 0, min = 0, int: intent = 0 } = {}) {
  const avg = (Number(dis) + Number(min) + Number(intent)) / 3;
  if (avg >= 80) return { ...PRESETS.radiant,  avg, key: "radiant" };
  if (avg >= 65) return { ...PRESETS.focused,  avg, key: "focused" };
  if (avg >= 45) return { ...PRESETS.steady,   avg, key: "steady" };
  if (avg >= 25) return { ...PRESETS.drifting, avg, key: "drifting" };
  return                  { ...PRESETS.quiet,    avg, key: "quiet" };
}

export function vibeFromScores(scores) {
  const p = presetForScores(scores);
  return { word: p.word, brief: p.brief, key: p.key, avg: p.avg };
}

/**
 * Apply preset to :root CSS variables. Existing transitions on .orb
 * make the change feel like a slow color shift, not a snap.
 */
export function applyAura(scores) {
  const p = presetForScores(scores);
  const root = document.documentElement;
  root.style.setProperty("--orb-1", p.o1);
  root.style.setProperty("--orb-2", p.o2);
  root.style.setProperty("--orb-3", p.o3);
  root.style.setProperty("--orb-4", p.o4);
  root.style.setProperty("--orb-glow",      p.glow);
  root.style.setProperty("--orb-glow-soft", p.glowSoft);
  root.style.setProperty("--orb-breathe-dur", p.breatheDur);
  root.dataset.auraKey = p.key;
  return p;
}

/** Reset to the default brand orb (no aura context). */
export function resetAura() {
  const root = document.documentElement;
  root.style.removeProperty("--orb-1");
  root.style.removeProperty("--orb-2");
  root.style.removeProperty("--orb-3");
  root.style.removeProperty("--orb-4");
  root.style.removeProperty("--orb-glow");
  root.style.removeProperty("--orb-glow-soft");
  root.style.removeProperty("--orb-breathe-dur");
  delete root.dataset.auraKey;
}

/** Returns the current preset's gradient as a CSS string — useful for
 *  off-screen elements (like the share card) that need a baked-in copy. */
export function gradientCSS(scores) {
  const p = presetForScores(scores);
  return `radial-gradient(circle at 32% 28%, ${p.o1} 0%, ${p.o2} 25%, ${p.o3} 55%, ${p.o4} 85%)`;
}

export const AURA_PRESETS = PRESETS;

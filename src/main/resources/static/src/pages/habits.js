import { consumeIntent } from "../components/commandPalette.js";
import { showUndoToast } from "../components/undoToast.js";
import { getToken } from "../lib/auth.js";
import { addHabit, deleteHabit } from "../lib/store.js";
import { markDirty } from "../lib/cloudSync.js";
import { celebrateStreak } from "../lib/celebrate.js";

// ══════════════════════════════════════════════════════════════════════
// API HELPER
// ══════════════════════════════════════════════════════════════════════
async function api(endpoint, method = "GET", body = null) {
  let token = getToken();
  if (!token) return null;
  try { const p = JSON.parse(token); if (p.token) token = p.token; } catch {}
  token = token.replace(/^"|"$/g, "").replace(/^Bearer\s+/i, "");
  const opts = { method, headers: { Authorization: `Bearer ${token}` } };
  if (body) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
  try {
    const res = await fetch("/api" + endpoint, opts);
    if (res.status === 403) { localStorage.removeItem("lifeos_token"); location.reload(); return null; }
    if (!res.ok) return null;
    if (method === "DELETE") return { ok: true };
    try { return await res.json(); } catch { return { ok: true }; }
  } catch { return null; }
}

function escapeHtml(s) {
  return String(s || "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}

// ══════════════════════════════════════════════════════════════════════
// NATURAL LANGUAGE FOOD PARSER
// ══════════════════════════════════════════════════════════════════════

// Base kcal is per standard serving (1 piece / 1 katori / 100g as noted)
const FOOD_DB = {
  // ── Street food
  samosa:         { kcal: 150, unit: "piece", highVariance: true },
  "vada pav":     { kcal: 290, unit: "piece" },
  "pav bhaji":    { kcal: 260, unit: "plate" },
  "panipuri":     { kcal: 40,  unit: "piece" },
  "golgappa":     { kcal: 40,  unit: "piece" },
  "bhel puri":    { kcal: 180, unit: "plate" },
  "sev puri":     { kcal: 200, unit: "plate" },
  "dahi puri":    { kcal: 210, unit: "plate" },
  "kachori":      { kcal: 180, unit: "piece", highVariance: true },
  "pakora":       { kcal: 80,  unit: "piece" },
  "pakoda":       { kcal: 80,  unit: "piece" },
  // ── Breakfast
  idli:           { kcal: 80,  unit: "piece" },
  dosa:           { kcal: 170, unit: "piece", variants: { masala: 250, plain: 170 } },
  "masala dosa":  { kcal: 250, unit: "piece" },
  "rava dosa":    { kcal: 200, unit: "piece" },
  uttapam:        { kcal: 200, unit: "piece" },
  poha:           { kcal: 250, unit: "plate" },
  upma:           { kcal: 200, unit: "plate" },
  paratha:        { kcal: 200, unit: "piece", highVariance: true },
  "aloo paratha": { kcal: 260, unit: "piece" },
  "paneer paratha":{ kcal: 300, unit: "piece" },
  "methi paratha":{ kcal: 210, unit: "piece" },
  "bread":        { kcal: 70,  unit: "slice" },
  "white bread":  { kcal: 70,  unit: "slice" },
  "brown bread":  { kcal: 65,  unit: "slice" },
  // ── Rotis / Rice
  roti:           { kcal: 80,  unit: "piece" },
  chapati:        { kcal: 80,  unit: "piece" },
  naan:           { kcal: 180, unit: "piece" },
  "butter naan":  { kcal: 220, unit: "piece" },
  rice:           { kcal: 200, unit: "katori" },
  biryani:        { kcal: 400, unit: "plate", variants: { chicken: 450, veg: 300, mutton: 500 } },
  "fried rice":   { kcal: 300, unit: "plate" },
  pulao:          { kcal: 250, unit: "plate" },
  khichdi:        { kcal: 180, unit: "katori" },
  // ── Curries / Dal
  dal:            { kcal: 130, unit: "katori" },
  "dal tadka":    { kcal: 160, unit: "katori" },
  "dal makhani":  { kcal: 200, unit: "katori" },
  sambar:         { kcal: 100, unit: "katori" },
  chole:          { kcal: 200, unit: "katori" },
  rajma:          { kcal: 200, unit: "katori" },
  "paneer butter masala": { kcal: 280, unit: "katori" },
  "palak paneer": { kcal: 220, unit: "katori" },
  "shahi paneer": { kcal: 300, unit: "katori" },
  "aloo gobi":    { kcal: 150, unit: "katori" },
  "matar paneer": { kcal: 240, unit: "katori" },
  "butter chicken":{ kcal: 280, unit: "katori" },
  "chicken curry":{ kcal: 250, unit: "katori" },
  "mutton curry": { kcal: 300, unit: "katori" },
  "fish curry":   { kcal: 220, unit: "katori" },
  raita:          { kcal: 80,  unit: "katori" },
  // ── Proteins
  egg:            { kcal: 70,  unit: "piece", variants: { boiled: 70, fried: 100, scrambled: 110 } },
  "boiled egg":   { kcal: 70,  unit: "piece" },
  "fried egg":    { kcal: 100, unit: "piece" },
  paneer:         { kcal: 265, unit: "100g" },
  chicken:        { kcal: 165, unit: "100g", variants: { grilled: 160, fried: 250, boiled: 165 } },
  "chicken breast":{ kcal: 165, unit: "100g" },
  fish:           { kcal: 150, unit: "100g" },
  // ── Drinks
  "masala chai":  { kcal: 90,  unit: "cup" },
  chai:           { kcal: 90,  unit: "cup" },
  tea:            { kcal: 60,  unit: "cup" },
  "green tea":    { kcal: 5,   unit: "cup" },
  coffee:         { kcal: 60,  unit: "cup" },
  "filter coffee":{ kcal: 80,  unit: "cup" },
  milk:           { kcal: 130, unit: "glass" },
  lassi:          { kcal: 180, unit: "glass", variants: { sweet: 220, salted: 120 } },
  "sweet lassi":  { kcal: 220, unit: "glass" },
  buttermilk:     { kcal: 60,  unit: "glass" },
  chaas:          { kcal: 60,  unit: "glass" },
  juice:          { kcal: 120, unit: "glass" },
  "coconut water":{ kcal: 45,  unit: "glass" },
  // ── Snacks
  banana:         { kcal: 90,  unit: "piece" },
  apple:          { kcal: 80,  unit: "piece" },
  mango:          { kcal: 100, unit: "piece" },
  oats:           { kcal: 300, unit: "bowl" },
  "dry fruits":   { kcal: 170, unit: "handful" },
  almonds:        { kcal: 140, unit: "handful" },
  walnuts:        { kcal: 130, unit: "handful" },
  cashew:         { kcal: 160, unit: "handful" },
  dates:          { kcal: 70,  unit: "piece" },
  "whey protein": { kcal: 120, unit: "scoop" },
  "protein shake":{ kcal: 200, unit: "glass" },
  // ── Sweets
  "gulab jamun":  { kcal: 175, unit: "piece" },
  jalebi:         { kcal: 150, unit: "piece" },
  halwa:          { kcal: 200, unit: "katori" },
  kheer:          { kcal: 160, unit: "katori" },
  barfi:          { kcal: 140, unit: "piece" },
  ladoo:          { kcal: 160, unit: "piece" },
  rasgulla:       { kcal: 110, unit: "piece" },
  // ── Fast food
  pizza:          { kcal: 266, unit: "slice" },
  burger:         { kcal: 295, unit: "piece" },
  fries:          { kcal: 312, unit: "plate" },
  chips:          { kcal: 150, unit: "handful" },
  chocolate:      { kcal: 150, unit: "piece" },
  "ice cream":    { kcal: 200, unit: "scoop" },
  noodles:        { kcal: 280, unit: "plate" },
  maggi:          { kcal: 350, unit: "plate" },
  pasta:          { kcal: 300, unit: "plate" },
};

const PORTION_MULTIPLIERS = {
  tiny: 0.35, small: 0.65, medium: 1.0, regular: 1.0, normal: 1.0,
  large: 1.35, big: 1.35, huge: 1.65, extra: 1.5, double: 2.0,
  half: 0.5, quarter: 0.25, full: 1.0,
};

// Parse a single food item string → { name, qty, kcal, confidence, note }
function parseFoodItem(raw) {
  const str = raw.trim().toLowerCase();

  // Extract leading number (1, 2, 0.5, half, quarter, a/an)
  let qty = 1;
  let rest = str;

  const numWord = { half: 0.5, quarter: 0.25, "a ": 1, "an ": 1, one: 1, two: 2, three: 3, four: 4, five: 5 };
  for (const [w, v] of Object.entries(numWord)) {
    if (rest.startsWith(w)) { qty = v; rest = rest.slice(w.length).trim(); break; }
  }
  const numMatch = rest.match(/^(\d+(\.\d+)?)\s*/);
  if (numMatch) { qty = parseFloat(numMatch[1]); rest = rest.slice(numMatch[0].length).trim(); }

  // Extract size modifier
  let sizeMult = 1.0;
  for (const [size, mult] of Object.entries(PORTION_MULTIPLIERS)) {
    const re = new RegExp(`\\b${size}\\b`);
    if (re.test(rest)) { sizeMult = mult; rest = rest.replace(re, "").trim(); break; }
  }

  // Extract variant keywords
  let variantMatch = null;
  const variantWords = ["masala","baked","fried","boiled","grilled","scrambled","chicken","veg","mutton","sweet","salted","plain","butter","stuffed"];
  for (const v of variantWords) {
    if (rest.includes(v)) { variantMatch = v; break; }
  }

  // Clean up portion unit words that aren't food names
  const unitWords = ["cup","cups","katori","bowl","bowls","plate","plates","glass","glasses","piece","pieces","pcs","slice","slices","scoop","scoops","handful","handfuls","serving","servings","portion","portions","roti","rotis"];
  let portionUnit = null;
  for (const u of unitWords) {
    const re = new RegExp(`\\b${u}\\b`);
    if (re.test(rest)) { portionUnit = u; rest = rest.replace(re, "").trim(); }
  }

  // Remove filler words
  rest = rest.replace(/\b(of|with|and|some|the|fresh|hot|homemade|made|cooked|steamed)\b/g, "").replace(/\s+/g, " ").trim();

  // Try exact match first, then partial match
  let matchedKey = null;
  let matchedEntry = null;

  // Exact
  if (FOOD_DB[rest]) { matchedKey = rest; matchedEntry = FOOD_DB[rest]; }

  // Partial — longest key that appears in the string
  if (!matchedKey) {
    let bestLen = 0;
    for (const key of Object.keys(FOOD_DB)) {
      if (rest.includes(key) && key.length > bestLen) {
        matchedKey = key; matchedEntry = FOOD_DB[key]; bestLen = key.length;
      }
    }
  }

  // Try original string too (before cleaning)
  if (!matchedKey) {
    const origClean = str.replace(/\b(cup|plate|glass|bowl|piece|pcs|slice|scoop|katori)\b/g,"").replace(/\d+(\.\d+)?/g,"").replace(/\b(small|large|medium|big|half|quarter|tiny|huge)\b/g,"").replace(/\s+/g," ").trim();
    for (const key of Object.keys(FOOD_DB)) {
      if (origClean.includes(key)) { matchedKey = key; matchedEntry = FOOD_DB[key]; break; }
    }
  }

  if (!matchedKey || !matchedEntry) {
    return { name: raw.trim(), qty, kcal: 0, confidence: "low", note: "Couldn't identify — enter kcal manually" };
  }

  let baseKcal = matchedEntry.kcal;

  // Apply variant if found
  if (variantMatch && matchedEntry.variants && matchedEntry.variants[variantMatch]) {
    baseKcal = matchedEntry.variants[variantMatch];
  }

  const totalKcal = Math.round(qty * sizeMult * baseKcal);
  const confidence = matchedEntry.highVariance ? "medium" : "high";
  const note = matchedEntry.highVariance ? "Calories vary by preparation/size." : null;

  return {
    name: matchedKey.split(" ").map(w => w[0].toUpperCase() + w.slice(1)).join(" "),
    displayName: raw.trim(),
    qty,
    sizeMult,
    baseKcal,
    kcal: totalKcal,
    unit: matchedEntry.unit,
    confidence,
    note,
  };
}

// Parse full natural language food string → array of parsed items + total
function parseNaturalFood(input) {
  if (!input || !input.trim()) return { items: [], total: 0, confidence: "low" };
  const parts = input.split(/[,;+&]/).map(s => s.trim()).filter(Boolean);
  const items = parts.map(parseFoodItem);
  const total = items.reduce((s, i) => s + i.kcal, 0);
  const lowCount = items.filter(i => i.confidence === "low").length;
  const overallConf = lowCount === 0 ? "high" : lowCount < items.length ? "medium" : "low";
  return { items, total, confidence: overallConf };
}

// ══════════════════════════════════════════════════════════════════════
// BODY STATS + MEDICAL-AWARE TDEE
// ══════════════════════════════════════════════════════════════════════
function getBodyStats() {
  try { return JSON.parse(localStorage.getItem("lifeos_body_stats") || "{}"); } catch { return {}; }
}
function saveBodyStats(s) { localStorage.setItem("lifeos_body_stats", JSON.stringify(s)); markDirty("lifeos_body_stats"); }

function calcBMR(weight, height, age, sex = "male") {
  if (!weight || !height || !age) return null;
  const base = 10 * weight + 6.25 * height - 5 * age;
  return Math.round(sex === "female" ? base - 161 : base + 5);
}

function calcTDEEBase(bmr, activity) {
  const factors = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, athlete: 1.9 };
  return bmr ? Math.round(bmr * (factors[activity] || 1.375)) : null;
}

function calcTDEEMedical(bmr, activity, conditions = [], medications = [], goal = "maintain") {
  let tdee = calcTDEEBase(bmr, activity);
  if (!tdee) return null;

  let modifier = 1.0;
  const notes = [];

  if (conditions.includes("hypothyroidism_untreated")) {
    modifier *= 0.88;
    notes.push("Untreated hypothyroidism reduces metabolic rate by ~12%.");
  } else if (conditions.includes("hypothyroidism_managed")) {
    modifier *= 0.95;
    notes.push("Managed hypothyroidism: mild metabolic reduction (~5%).");
  }
  if (conditions.includes("hyperthyroidism")) {
    modifier *= 1.12;
    notes.push("Hyperthyroidism increases metabolic rate by ~12%.");
  }
  if (conditions.includes("pcos")) {
    modifier *= 0.95;
    notes.push("PCOS: insulin resistance reduces metabolic efficiency (~5%).");
  }
  if (conditions.includes("diabetes_t2")) {
    modifier *= 0.95;
    notes.push("Type 2 diabetes: accounts for insulin resistance in calculations.");
  }
  if (medications.includes("beta_blockers")) {
    modifier *= 0.93;
    notes.push("Beta blockers lower resting metabolic rate (~7%).");
  }
  if (medications.includes("corticosteroids")) {
    modifier *= 1.06;
    notes.push("Corticosteroids increase metabolic demands slightly.");
  }

  let adjusted = Math.round(tdee * modifier);

  // Goal offset
  if (goal === "lose")    adjusted -= 500;
  if (goal === "gain")    adjusted += 300;

  return { tdee: adjusted, baseTdee: tdee, modifier, notes, goal };
}

function calcBMI(weight, height) {
  if (!weight || !height) return null;
  const m = height / 100;
  return Math.round((weight / (m * m)) * 10) / 10;
}
function bmiLabel(bmi) {
  if (bmi == null) return "—";
  if (bmi < 18.5) return "Underweight";
  if (bmi < 25)   return "Healthy";
  if (bmi < 30)   return "Overweight";
  return "Obese";
}

// ══════════════════════════════════════════════════════════════════════
// DATE / STREAK HELPERS
// ══════════════════════════════════════════════════════════════════════
function todayServerIndex()  { return new Date().getDay(); }
function todayDisplayIndex() { return (new Date().getDay() + 6) % 7; }
function getCompletionToday(habits) {
  const day  = todayServerIndex();
  const done = habits.filter(h => (h.weeklyHistory || "")[day] === "1").length;
  return { done, total: habits.length, pct: habits.length ? Math.round((done / habits.length) * 100) : 0 };
}
function maxStreak(habits) { return Math.max(...habits.map(h => Number(h.currentStreak || 0)), 0); }
const DAY_LABELS = ["M","T","W","T","F","S","S"];
// Full, unambiguous day codes in DISPLAY order (Mon=0 … Sun=6).
const FULL_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * parseDays(days) → array of display indices [0..6].
 * Accepts: an array of FULL_DAYS codes (["Mon","Wed"]) or indices,
 *          a comma/space string of codes ("Mon,Wed"),
 *          or a legacy single-letter blob ("MWFSS" — ambiguous, treated as every day).
 * Falls back to every day when empty/unrecognised.
 */
function parseDays(days) {
  if (days == null || days === "") return [0, 1, 2, 3, 4, 5, 6];
  let tokens = Array.isArray(days) ? days : String(days).split(/[,\s]+/).filter(Boolean);
  const idxs = tokens
    .map(t => (typeof t === "number" ? t : FULL_DAYS.indexOf(String(t))))
    .filter(i => i >= 0 && i <= 6);
  return idxs.length ? [...new Set(idxs)].sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5, 6];
}
function isScheduledToday(days) { return parseDays(days).includes(todayDisplayIndex()); }
function daysSummary(days) {
  const i = parseDays(days);
  return i.length === 7 ? "Every day" : i.map(x => FULL_DAYS[x]).join(" · ");
}

function isToday(item) {
  const d = item.date || item.entryDate || item.createdAt;
  if (!d) return false;
  const id = new Date(d), now = new Date();
  return id.getFullYear() === now.getFullYear() && id.getMonth() === now.getMonth() && id.getDate() === now.getDate();
}

// True when `done` is set AND the completion timestamp falls on today.
// Keeps the "Scheduled today" checklist from staying checked across days.
function isDoneToday(done, dateStr) {
  return !!done && !!dateStr && isToday({ date: dateStr });
}

// ══════════════════════════════════════════════════════════════════════
// RING SVG
// ══════════════════════════════════════════════════════════════════════
function ringSVG(pct, label, value, size = 160) {
  const C = 2 * Math.PI * 60;
  const offset = C * (1 - Math.min(100, pct) / 100);
  const numSize = Math.round(size * 0.225);
  return `
    <div style="position:relative;width:${size}px;height:${size}px;flex-shrink:0;">
      <svg viewBox="0 0 140 140" style="width:100%;height:100%;transform:rotate(-90deg);">
        <circle cx="70" cy="70" r="60" fill="none" stroke="var(--fill-06)" stroke-width="10"/>
        <circle cx="70" cy="70" r="60" fill="none" stroke="url(#ringGrad)" stroke-width="10" stroke-linecap="round"
          stroke-dasharray="${C}" stroke-dashoffset="${offset}"
          style="transition:stroke-dashoffset 1.4s var(--ease-out);"/>
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#c4b5fd"/>
            <stop offset="100%" stop-color="#818cf8"/>
          </linearGradient>
        </defs>
      </svg>
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;">
        <div class="t-num" style="font-size:${numSize}px;line-height:1;">${value}</div>
        <div class="eyebrow" style="font-size:10px;margin-top:6px;">${label}</div>
      </div>
    </div>`;
}

// ══════════════════════════════════════════════════════════════════════
// ONBOARDING (first-time setup)
// ══════════════════════════════════════════════════════════════════════
function needsOnboarding() {
  const s = getBodyStats();
  return !s.weight || !s.height || !s.onboardingDone;
}

function openOnboarding(onDone, opts = {}) {
  document.getElementById("p2-onboarding")?.remove();

  const root = document.createElement("div");
  root.id = "p2-onboarding";
  root.innerHTML = `
    <style>
      #p2-ob-screen {
        position: fixed !important; inset: 0 !important;
        background: rgba(0,0,0,0.85) !important;
        backdrop-filter: blur(12px) !important;
        z-index: 9999 !important;
        display: flex !important; align-items: center !important; justify-content: center !important;
        padding: 20px !important;
        animation: ob-fade 0.25s ease;
      }
      @keyframes ob-fade { from { opacity:0; } to { opacity:1; } }
      #p2-ob-card {
        background: #111113 !important;
        border: 1px solid var(--fill-10) !important;
        border-radius: 24px !important;
        padding: 36px !important;
        width: 100% !important; max-width: 520px !important;
        position: relative !important;
      }
      .ob-step { display: none; }
      .ob-step.active { display: block; }
      .ob-progress {
        display: flex; gap: 6px; margin-bottom: 32px;
      }
      .ob-pip {
        height: 3px; flex: 1; border-radius: 999px;
        background: var(--fill-10);
        transition: background 0.3s;
      }
      .ob-pip.done { background: #818cf8; }
      .ob-label {
        font-size: 11px; font-weight: 600; letter-spacing: 0.08em;
        text-transform: uppercase; color: #818cf8; margin-bottom: 10px;
      }
      .ob-title { font-size: 26px; font-weight: 700; color: var(--text-primary); margin-bottom: 6px; letter-spacing: -0.02em; }
      .ob-sub   { font-size: 14px; color: var(--text-tertiary); margin-bottom: 28px; line-height: 1.5; }
      .ob-grid  { display: grid; gap: 14px; }
      .ob-grid-2 { grid-template-columns: 1fr 1fr; }
      .ob-field label { display: block; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-tertiary); margin-bottom: 8px; }
      .ob-input {
        width: 100%; padding: 12px 14px; background: var(--fill-04) !important;
        border: 1px solid var(--fill-08) !important;
        border-radius: 12px !important; color: var(--text-primary) !important;
        font-size: 15px !important; font-family: inherit !important; outline: none !important;
        -webkit-appearance: none !important; box-sizing: border-box;
        color-scheme: dark !important;
      }
      .ob-input:focus { border-color: rgba(129,140,248,0.5) !important; }
      .ob-select { appearance: none !important; -webkit-appearance: none !important; }
      .ob-btn-row { display: flex; gap: 10px; margin-top: 28px; justify-content: flex-end; }
      .ob-btn-skip {
        background: transparent; border: 1px solid var(--fill-10);
        color: var(--text-tertiary); font-size: 13px; font-family: inherit;
        padding: 11px 20px; border-radius: 999px; cursor: pointer;
      }
      .ob-btn-next {
        background: #818cf8; border: none; color: white;
        font-size: 13px; font-weight: 600; font-family: inherit;
        padding: 11px 24px; border-radius: 999px; cursor: pointer;
        transition: opacity 0.15s;
      }
      .ob-btn-next:hover { opacity: 0.88; }

      /* Condition checkboxes */
      .ob-check-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .ob-check-item {
        display: flex; align-items: center; gap: 10px;
        padding: 12px 14px; border: 1px solid var(--fill-08);
        border-radius: 12px; cursor: pointer; transition: all 0.15s;
      }
      .ob-check-item:hover { border-color: rgba(129,140,248,0.3); }
      .ob-check-item input[type="checkbox"] { display: none; }
      .ob-check-box {
        width: 18px; height: 18px; border: 1.5px solid var(--line-strong);
        border-radius: 5px; flex-shrink: 0; display: flex; align-items: center;
        justify-content: center; transition: all 0.15s;
      }
      .ob-check-box::after {
        content: "✓"; color: #fff; font-size: 12px; font-weight: 800;
        line-height: 1; opacity: 0; transform: scale(0.6);
        transition: opacity 0.12s, transform 0.12s;
      }
      .ob-check-item.checked .ob-check-box {
        background: #818cf8; border-color: #818cf8;
      }
      .ob-check-item.checked .ob-check-box::after { opacity: 1; transform: scale(1); }
      .ob-check-item.checked { border-color: rgba(129,140,248,0.35); background: rgba(129,140,248,0.08); }
      .ob-check-label { font-size: 13px; font-weight: 500; color: var(--text-secondary); line-height: 1.3; }
      .ob-check-sub { font-size: 11px; color: var(--text-tertiary); margin-top: 2px; }

      /* Activity cards */
      .ob-act-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .ob-act-card {
        padding: 14px; border: 1px solid var(--fill-08);
        border-radius: 14px; cursor: pointer; transition: all 0.15s;
      }
      .ob-act-card:hover { border-color: rgba(129,140,248,0.3); }
      .ob-act-card.selected { border-color: #818cf8; background: rgba(129,140,248,0.12); }
      .ob-act-card input { display: none; }
      .ob-act-name { font-size: 13px; font-weight: 600; color: var(--text-primary); margin-bottom: 3px; }
      .ob-act-desc { font-size: 11px; color: var(--text-tertiary); line-height: 1.3; }

      /* Goal pills */
      .ob-goal-row { display: flex; gap: 8px; flex-wrap: wrap; }
      .ob-goal-pill {
        flex: 1; min-width: 100px; padding: 14px; text-align: center;
        border: 1px solid var(--fill-08); border-radius: 14px;
        cursor: pointer; transition: all 0.15s;
      }
      .ob-goal-pill:hover { border-color: rgba(129,140,248,0.3); }
      .ob-goal-pill.selected { border-color: #818cf8; background: rgba(129,140,248,0.12); }
      .ob-goal-pill input { display: none; }
      .ob-goal-emoji { font-size: 24px; display: block; margin-bottom: 6px; }
      .ob-goal-name { font-size: 13px; font-weight: 600; color: var(--text-primary); }
      .ob-goal-sub { font-size: 11px; color: var(--text-tertiary); margin-top: 3px; }
    </style>

    <div id="p2-ob-screen">
      <div id="p2-ob-card">
        <!-- Progress -->
        <div class="ob-progress">
          <div class="ob-pip done" id="ob-pip-0"></div>
          <div class="ob-pip" id="ob-pip-1"></div>
          <div class="ob-pip" id="ob-pip-2"></div>
          <div class="ob-pip" id="ob-pip-3"></div>
        </div>

        <!-- Step 1: Basic stats -->
        <div class="ob-step active" id="ob-step-0">
          <div class="ob-label">Step 1 of 4</div>
          <div class="ob-title">Let's set up your profile</div>
          <div class="ob-sub">This gives you accurate calorie targets. Takes 60 seconds.</div>
          <div class="ob-grid ob-grid-2">
            <div class="ob-field">
              <label>Age</label>
              <input class="ob-input" id="ob-age" type="number" min="10" max="100" placeholder="25" inputmode="numeric">
            </div>
            <div class="ob-field">
              <label>Sex</label>
              <select class="ob-input ob-select" id="ob-sex">
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </div>
            <div class="ob-field">
              <label>Height (cm)</label>
              <input class="ob-input" id="ob-height" type="number" min="100" max="250" placeholder="175" inputmode="numeric">
            </div>
            <div class="ob-field">
              <label>Weight (kg)</label>
              <input class="ob-input" id="ob-weight" type="number" min="30" max="300" step="0.1" placeholder="70" inputmode="decimal">
            </div>
          </div>
          <div class="ob-btn-row">
            <button class="ob-btn-skip" id="ob-skip">Skip setup</button>
            <button class="ob-btn-next" id="ob-next-0">Next →</button>
          </div>
        </div>

        <!-- Step 2: Activity -->
        <div class="ob-step" id="ob-step-1">
          <div class="ob-label">Step 2 of 4</div>
          <div class="ob-title">How active are you?</div>
          <div class="ob-sub">Be honest — this directly affects your calorie target.</div>
          <div class="ob-act-grid">
            ${[
              ["sedentary", "Desk job", "Little to no exercise. Mostly sitting."],
              ["light",     "Light",    "1–3 workouts per week."],
              ["moderate",  "Moderate", "3–5 workouts per week."],
              ["active",    "Active",   "Hard training 6–7 days/week."],
              ["athlete",   "Athlete",  "Twice-a-day training."],
            ].map(([v, name, desc], i) => `
              <label class="ob-act-card ${i === 1 ? "selected" : ""}" data-act="${v}">
                <input type="radio" name="ob-activity" value="${v}" ${i === 1 ? "checked" : ""}>
                <div class="ob-act-name">${name}</div>
                <div class="ob-act-desc">${desc}</div>
              </label>
            `).join("")}
          </div>
          <div class="ob-btn-row">
            <button class="ob-btn-skip" id="ob-prev-1">← Back</button>
            <button class="ob-btn-next" id="ob-next-1">Next →</button>
          </div>
        </div>

        <!-- Step 3: Goal -->
        <div class="ob-step" id="ob-step-2">
          <div class="ob-label">Step 3 of 4</div>
          <div class="ob-title">What's your goal?</div>
          <div class="ob-sub">This sets your calorie deficit or surplus.</div>
          <div class="ob-goal-row">
            ${[
              ["lose",     "🔥", "Lose fat",    "−500 kcal/day"],
              ["maintain", "⚖️", "Stay lean",   "At TDEE"],
              ["gain",     "💪", "Build muscle", "+300 kcal/day"],
            ].map(([v, emoji, name, sub], i) => `
              <label class="ob-goal-pill ${i === 1 ? "selected" : ""}" data-goal="${v}">
                <input type="radio" name="ob-goal" value="${v}" ${i === 1 ? "checked" : ""}>
                <span class="ob-goal-emoji">${emoji}</span>
                <div class="ob-goal-name">${name}</div>
                <div class="ob-goal-sub">${sub}</div>
              </label>
            `).join("")}
          </div>
          <div class="ob-btn-row">
            <button class="ob-btn-skip" id="ob-prev-2">← Back</button>
            <button class="ob-btn-next" id="ob-next-2">Next →</button>
          </div>
        </div>

        <!-- Step 4: Medical conditions -->
        <div class="ob-step" id="ob-step-3">
          <div class="ob-label">Step 4 of 4</div>
          <div class="ob-title">Any health conditions?</div>
          <div class="ob-sub">These adjust your calorie calculations. Skip if none apply.</div>
          <div class="ob-check-grid" id="ob-conditions-grid">
            ${[
              ["diabetes_t2",               "Type 2 Diabetes",         "Adjusts for insulin resistance"],
              ["hypothyroidism_untreated",   "Hypothyroid (untreated)", "Reduces TDEE by ~12%"],
              ["hypothyroidism_managed",     "Hypothyroid (managed)",   "Reduces TDEE by ~5%"],
              ["hyperthyroidism",            "Hyperthyroidism",         "Increases TDEE by ~12%"],
              ["pcos",                       "PCOS / PCOD",             "Adjusts for metabolic impact"],
              ["hypertension",               "Hypertension",            "Noted in your profile"],
              ["heart_disease",              "Heart disease",           "Noted in your profile"],
              ["none",                       "None of the above",       ""],
            ].map(([v, name, sub]) => `
              <div class="ob-check-item" data-cond="${v}">
                <div class="ob-check-box"></div>
                <div>
                  <div class="ob-check-label">${name}</div>
                  ${sub ? `<div class="ob-check-sub">${sub}</div>` : ""}
                </div>
              </div>
            `).join("")}
          </div>

          <div style="margin-top: 20px;">
            <div style="font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-tertiary); margin-bottom: 10px;">Medications that affect metabolism</div>
            <div class="ob-check-grid" id="ob-meds-grid">
              ${[
                ["beta_blockers",   "Beta blockers",    "For BP/heart — reduces BMR ~7%"],
                ["corticosteroids", "Corticosteroids",  "Steroids — slightly increases needs"],
                ["levothyroxine",   "Levothyroxine",    "Thyroid medication"],
                ["metformin",       "Metformin",        "For diabetes"],
              ].map(([v, name, sub]) => `
                <div class="ob-check-item" data-med="${v}">
                  <div class="ob-check-box"></div>
                  <div>
                    <div class="ob-check-label">${name}</div>
                    <div class="ob-check-sub">${sub}</div>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>

          <div class="ob-btn-row">
            <button class="ob-btn-skip" id="ob-prev-3">← Back</button>
            <button class="ob-btn-next" id="ob-finish">Done ✓</button>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  // ── Wire onboarding ──
  let step = 0;
  const data = { age: null, sex: "male", height: null, weight: null, activity: "light", goal: "maintain", conditions: [], medications: [] };

  // Prefill from any existing profile so editing one part never wipes the rest.
  const _existing = getBodyStats() || {};
  data.age        = _existing.age ?? null;
  data.sex        = _existing.sex || "male";
  data.height     = _existing.height ?? null;
  data.weight     = _existing.weight ?? null;
  data.activity   = _existing.activity || "light";
  data.goal       = _existing.goal || "maintain";
  data.conditions = Array.isArray(_existing.conditions)  ? [..._existing.conditions]  : [];
  data.medications= Array.isArray(_existing.medications) ? [..._existing.medications] : [];

  function goTo(n) {
    root.querySelector(".ob-step.active")?.classList.remove("active");
    root.querySelector(`#ob-step-${n}`)?.classList.add("active");
    // Update progress pips
    root.querySelectorAll(".ob-pip").forEach((p, i) => {
      p.classList.toggle("done", i <= n);
    });
    step = n;
  }

  // Activity card selection
  root.querySelectorAll(".ob-act-card").forEach(card => {
    card.addEventListener("click", () => {
      root.querySelectorAll(".ob-act-card").forEach(c => c.classList.remove("selected"));
      card.classList.add("selected");
      card.querySelector("input").checked = true;
      data.activity = card.dataset.act;
    });
  });

  // Goal pill selection
  root.querySelectorAll(".ob-goal-pill").forEach(pill => {
    pill.addEventListener("click", () => {
      root.querySelectorAll(".ob-goal-pill").forEach(p => p.classList.remove("selected"));
      pill.classList.add("selected");
      pill.querySelector("input").checked = true;
      data.goal = pill.dataset.goal;
    });
  });

  // Condition checkboxes
  root.querySelectorAll("[data-cond]").forEach(item => {
    item.addEventListener("click", () => {
      item.classList.toggle("checked");
      const v = item.dataset.cond;
      if (v === "none") {
        // Deselect all others
        root.querySelectorAll("[data-cond]:not([data-cond='none'])").forEach(i => i.classList.remove("checked"));
        data.conditions = [];
      } else {
        root.querySelector("[data-cond='none']")?.classList.remove("checked");
        if (item.classList.contains("checked")) data.conditions.push(v);
        else data.conditions = data.conditions.filter(c => c !== v);
      }
    });
  });

  // Medication checkboxes
  root.querySelectorAll("[data-med]").forEach(item => {
    item.addEventListener("click", () => {
      item.classList.toggle("checked");
      const v = item.dataset.med;
      if (item.classList.contains("checked")) data.medications.push(v);
      else data.medications = data.medications.filter(m => m !== v);
    });
  });

  // ── Prefill the UI from existing data ──
  const _setVal = (id, v) => { const el = root.querySelector(id); if (el && v != null) el.value = v; };
  _setVal("#ob-age", data.age); _setVal("#ob-height", data.height); _setVal("#ob-weight", data.weight); _setVal("#ob-sex", data.sex);
  root.querySelectorAll(".ob-act-card").forEach(c => {
    const on = c.dataset.act === data.activity;
    c.classList.toggle("selected", on); const i = c.querySelector("input"); if (i) i.checked = on;
  });
  root.querySelectorAll(".ob-goal-pill").forEach(p => {
    const on = p.dataset.goal === data.goal;
    p.classList.toggle("selected", on); const i = p.querySelector("input"); if (i) i.checked = on;
  });
  root.querySelectorAll("[data-cond]").forEach(it => it.classList.toggle("checked", data.conditions.includes(it.dataset.cond)));
  root.querySelectorAll("[data-med]").forEach(it => it.classList.toggle("checked", data.medications.includes(it.dataset.med)));

  // ── Conditions-only mode (from Body → "Add medical conditions") ──
  // Jump straight to Step 4, hide step progress, and turn "Back" into "Cancel".
  if (opts.conditionsOnly) {
    root.querySelector(".ob-progress")?.style.setProperty("display", "none");
    const t = root.querySelector("#ob-step-3 .ob-label"); if (t) t.textContent = "Health profile";
    const backBtn = root.querySelector("#ob-prev-3"); if (backBtn) backBtn.textContent = "Cancel";
    goTo(3);
  }

  // Nav
  root.querySelector("#ob-skip")?.addEventListener("click", () => {
    root.remove();
    onDone && onDone();
  });
  root.querySelector("#ob-next-0")?.addEventListener("click", () => {
    const age = parseFloat(root.querySelector("#ob-age").value);
    const height = parseFloat(root.querySelector("#ob-height").value);
    const weight = parseFloat(root.querySelector("#ob-weight").value);
    const sex = root.querySelector("#ob-sex").value;
    if (!age || !height || !weight) { root.querySelector("#ob-age").focus({ preventScroll: true }); return; }
    data.age = age; data.height = height; data.weight = weight; data.sex = sex;
    goTo(1);
  });
  root.querySelector("#ob-prev-1")?.addEventListener("click", () => goTo(0));
  root.querySelector("#ob-next-1")?.addEventListener("click", () => goTo(2));
  root.querySelector("#ob-prev-2")?.addEventListener("click", () => goTo(1));
  root.querySelector("#ob-next-2")?.addEventListener("click", () => goTo(3));
  root.querySelector("#ob-prev-3")?.addEventListener("click", () => {
    if (opts.conditionsOnly) { root.remove(); onDone && onDone(); return; }
    goTo(2);
  });
  root.querySelector("#ob-finish")?.addEventListener("click", () => {
    const stats = {
      age: data.age, sex: data.sex, height: data.height, weight: data.weight,
      activity: data.activity, goal: data.goal,
      conditions: data.conditions, medications: data.medications,
      onboardingDone: true,
    };
    saveBodyStats(stats);
    root.remove();
    onDone && onDone();
  });
}

// ══════════════════════════════════════════════════════════════════════
// PAGE EXPORT
// ══════════════════════════════════════════════════════════════════════
export const habitsPage = {
  id: "habits",
  title: "Life OS — Pulse",

  render() {
    return `
      <!-- Hero -->
      <section class="fade-in-up" style="display:flex;align-items:end;justify-content:space-between;gap:24px;margin-bottom:48px;flex-wrap:wrap;">
        <div>
          <div class="eyebrow" style="margin-bottom:14px;">Pulse</div>
          <h1 class="t-display">Move,<br><span style="color:var(--text-tertiary);">every day.</span></h1>
          <p class="t-body" style="margin-top:14px;max-width:520px;" id="pulseSummary">Loading your rhythm…</p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
          <button class="btn-ghost" id="pulseSetupBtn" style="font-size:13px;padding:10px 18px;">⚙ Setup profile</button>
          <button class="btn-primary" data-action="habit-add">+ Add habit</button>
        </div>
      </section>

      <!-- Once-a-day nudge: what's still open for a perfect day -->
      <section id="habitNudge" class="fade-in-up" style="display:none;margin-bottom:32px;"></section>

      <!-- Stat band — streak (hero) + today/week rings, one quiet row -->
      <section class="fade-in-up delay-1" id="streakHero"
        style="display:flex;align-items:center;justify-content:space-between;gap:40px;flex-wrap:wrap;
               padding:40px 0;border-top:1px solid var(--line-hairline);border-bottom:1px solid var(--line-hairline);
               margin-bottom:56px;">
        <div>
          <div class="eyebrow" style="margin-bottom:10px;">Perfect-day streak</div>
          <div style="display:flex;align-items:baseline;gap:10px;">
            <span id="streakHeroNum" class="t-num" style="font-size:clamp(56px,8vw,88px);line-height:1;letter-spacing:-0.04em;font-variant-numeric:tabular-nums;">—</span>
            <span style="font-size:clamp(20px,3vw,28px);color:var(--text-tertiary);font-weight:500;">days</span>
          </div>
          <p id="streakHeroSub" class="t-meta" style="margin-top:10px;font-size:14px;">Loading your streak…</p>
        </div>
        <div style="display:flex;gap:20px;flex-wrap:wrap;">
          <div id="ringToday"></div>
          <div id="ringWeek"></div>
        </div>
      </section>

      <!-- Habits list -->
      <section class="reveal" style="margin-bottom:56px;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:20px;">
          <h3 class="t-h3">Habits</h3>
          <span class="t-meta" id="habitsCount"></span>
        </div>
        <div id="habitList" class="tile" style="padding:0;overflow:hidden;">
          <div style="padding:24px;text-align:center;color:var(--text-tertiary);">Loading habits…</div>
        </div>
      </section>

      <!-- Pillar tabs -->
      <section class="reveal">
        <div style="display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin-bottom:16px;">
          <h3 class="t-h3">Pillars</h3>
          <span class="t-meta">Everything you maintain</span>
        </div>
        <div style="display:flex;margin-bottom:20px;max-width:100%;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;">
          <div style="display:inline-flex;flex-wrap:nowrap;gap:4px;background:var(--fill-04);padding:4px;border-radius:999px;border:1px solid var(--line-hairline);">
            ${[["Workout","fitness_center"],["Food","restaurant"],["Care","spa"],["Supplements","pill"],["Junk","fastfood"],["Body","monitor_weight"]].map(([p, icon], i) => `
              <button data-pillar="${p.toLowerCase()}" class="pillar-tab ${i === 0 ? "is-active" : ""}"
                style="display:inline-flex;align-items:center;gap:7px;padding:8px 16px;font-size:13px;font-weight:500;font-family:inherit;border:none;border-radius:999px;cursor:pointer;background:${i === 0 ? "var(--fill-10)" : "transparent"};color:${i === 0 ? "var(--text-primary)" : "var(--text-secondary)"};white-space:nowrap;flex-shrink:0;transition:background 0.2s var(--ease-out), color 0.2s var(--ease-out);">
                <span class="material-symbols-outlined" style="font-size:16px;font-variation-settings:'FILL' 0,'wght' 300,'GRAD' 0,'opsz' 20;">${icon}</span>
                ${p}
              </button>
            `).join("")}
          </div>
        </div>
        <div id="pillarPanel"></div>
      </section>

      <!-- Add habit modal -->
      <div id="habitModal" class="lifeos-overlay" data-open="false" inert>
        <div style="max-width:420px;margin:14vh auto 0;padding:0 20px;">
          <div style="background:var(--bg-elev-2);border:1px solid var(--line-soft);border-radius:var(--r-lg);overflow:hidden;animation:spot-rise 0.32s var(--ease-out);">
            <div style="padding:24px;">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:20px;">
                <h3 class="t-h3">New habit</h3>
                <button data-action="habit-add-close" style="background:none;border:none;color:var(--text-tertiary);font-size:18px;cursor:pointer;padding:4px;">✕</button>
              </div>
              <form id="habitForm" style="display:flex;flex-direction:column;gap:14px;">
                <div>
                  <label class="field-label">Name</label>
                  <input id="habitName" name="name" required class="field" placeholder="Read 20 minutes" autocomplete="off"/>
                </div>
                <div>
                  <label class="field-label" style="display:block;margin-bottom:8px;">Type</label>
                  <div id="habitTypeToggle" style="display:flex;gap:6px;">
                    ${[["habit","Habit"],["workout","Workout"]].map(([v,l],i) => `<label style="flex:1;text-align:center;padding:10px;border:1px solid var(--line-hairline);border-radius:var(--r-sm);cursor:pointer;font-size:13px;font-weight:500;"><input type="radio" name="habitType" value="${v}" ${i===0?"checked":""} style="display:none;"/><span>${l}</span></label>`).join("")}
                  </div>
                  <div style="margin-top:6px;font-size:11px;color:var(--text-tertiary);" id="habitTypeHint">Tracked as a recurring habit.</div>
                </div>
                <div id="habitDaysBlock">
                  <label class="field-label" style="display:block;margin-bottom:8px;">Which days</label>
                  <div id="habitDaysPicker" style="display:flex;gap:6px;">
                    ${DAY_LABELS.map((d,i) => `
                      <button type="button" data-habit-day="${i}"
                        style="flex:1;height:36px;border-radius:50%;border:1px solid transparent;background:rgba(129,140,248,0.45);color:white;font-size:12px;font-weight:600;cursor:pointer;transition:all 0.2s var(--ease-out);">
                        ${d}
                      </button>`).join("")}
                  </div>
                  <input type="hidden" name="habitDays" id="habitDaysHidden" value="7"/>
                  <div style="margin-top:6px;font-size:11px;color:var(--text-tertiary);" id="habitDaysLabel">Every day · 7 days/week</div>
                </div>
                <button type="submit" class="btn-primary" style="width:100%;justify-content:center;padding:13px;margin-top:6px;">Add habit</button>
              </form>
            </div>
          </div>
        </div>
      </div>

      <!-- Pillar item modal -->
      <div id="pillarModal" class="lifeos-overlay" data-open="false" inert>
        <div style="max-width:480px;margin:8vh auto 0;padding:0 20px;">
          <div style="background:var(--bg-elev-2);border:1px solid var(--line-soft);border-radius:var(--r-lg);overflow:hidden;animation:spot-rise 0.32s var(--ease-out);">
            <div style="padding:24px;">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:20px;">
                <h3 class="t-h3" id="pillarModalTitle">Add</h3>
                <button data-action="pillar-add-close" style="background:none;border:none;color:var(--text-tertiary);font-size:18px;cursor:pointer;padding:4px;">✕</button>
              </div>
              <form id="pillarForm" style="display:flex;flex-direction:column;gap:14px;">
                <input type="hidden" name="editId" id="pillarEditId" value=""/>
                <input type="hidden" name="editKind" id="pillarEditKind" value=""/>
                <div>
                  <label class="field-label">Name</label>
                  <input name="name" required class="field" placeholder="" autocomplete="off"/>
                </div>
                <div id="pillarExtra"></div>
                <button type="submit" id="pillarSubmitBtn" class="btn-primary" style="width:100%;justify-content:center;padding:13px;margin-top:6px;">Add</button>
              </form>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  async afterRender() {
    let habits      = [];
    let workouts    = [];
    let foods       = [];
    let supplements = [];
    let allProducts = [];
    let junkItems   = [];
    let streaks     = null;
    let activePillar = "workout";

    // Show onboarding if first time
    if (needsOnboarding()) {
      setTimeout(() => openOnboarding(() => {
        loadAll();
      }), 400);
    }

    document.getElementById("pulseSetupBtn")?.addEventListener("click", () => {
      openOnboarding(() => { loadAll(); });
    });

    async function loadAll() {
      const panel = document.getElementById("pillarPanel");
      if (panel) panel.innerHTML = `<div style="padding:48px;text-align:center;color:var(--text-tertiary);font-size:14px;">Loading pillars…</div>`;

      const [h, w, f, sup, prods, junk, st] = await Promise.all([
        api("/habits"), api("/workouts"), api("/foods"),
        api("/supplements"), api("/products"), api("/junk"),
        api("/habits/streaks"),
      ]);

      if (h === null && w === null) {
        if (panel) panel.innerHTML = `<div style="padding:48px;text-align:center;color:var(--text-tertiary);font-size:14px;">Could not load data — check connection.</div>`;
        return;
      }

      habits      = h     || [];
      workouts    = w     || [];
      foods       = f     || [];
      supplements = sup   || [];
      allProducts = prods || [];
      junkItems   = junk  || [];
      streaks     = st    || null;
      renderAll();
      maybeShowNudge();
    }

    function renderAll() {
      const { done, total, pct } = getCompletionToday(habits);
      const streak = streaks ? Number(streaks.showUpStreak || 0) : maxStreak(habits);
      const stats  = getBodyStats();
      const bmr    = calcBMR(stats.weight, stats.height, stats.age, stats.sex);
      const tdeeObj = calcTDEEMedical(bmr, stats.activity, stats.conditions || [], stats.medications || [], stats.goal);
      const tdee   = tdeeObj?.tdee || null;

      const summary = document.getElementById("pulseSummary");
      if (summary) {
        if (total === 0) {
          summary.innerHTML = `Add your first habit. <b>One small thing</b>, every day.`;
        } else {
          const parts = [`<b>${done} of ${total}</b> done today`];
          if (streak > 0) parts.push(`<b>${streak}-day</b> streak`);
          const todayFoods = foods.filter(isToday);
          const totalKcalIn = todayFoods.reduce((s, f) => {
            const parsed = parseNaturalFood(f.name + (f.qty ? ", " + f.qty : ""));
            return s + (parsed.total || 0);
          }, 0);
          if (totalKcalIn > 0 && tdee) {
            const net = tdee - totalKcalIn;
            parts.push(`<b>${totalKcalIn} kcal</b> in · <b>${Math.abs(net)} kcal</b> ${net >= 0 ? "remaining" : "over"}`);
          } else if (totalKcalIn > 0) {
            parts.push(`<b>${totalKcalIn} kcal</b> logged`);
          }
          summary.innerHTML = parts.join(" · ");
        }
      }

      const weekDoneSum  = habits.reduce((s, h) => s + ((h.weeklyHistory || "").match(/1/g)?.length || 0), 0);
      // Divide by days elapsed this week (backend week starts Sunday), not a
      // flat 7 — otherwise Sunday morning reads ~14% with everything done.
      const daysElapsed  = new Date().getDay() + 1; // Sun=1 … Sat=7
      const weekTotalSum = (habits.length * daysElapsed) || 1;
      const weekPct = Math.min(100, Math.round((weekDoneSum / weekTotalSum) * 100));

      const ringTodayEl = document.getElementById("ringToday");
      const ringWeekEl  = document.getElementById("ringWeek");
      if (ringTodayEl) ringTodayEl.innerHTML = ringSVG(pct, "Today", total ? `${done}/${total}` : "—", 124);
      if (ringWeekEl)  ringWeekEl.innerHTML  = ringSVG(weekPct, "Week", habits.length ? weekPct + "%" : "—", 124);

      renderHabits();
      renderPillar(activePillar);
      updateStreakHero();
      document.querySelectorAll(".reveal:not(.is-visible)").forEach(el => el.classList.add("is-visible"));
    }

    function updateStreakHero() {
      const numEl = document.getElementById("streakHeroNum");
      const subEl = document.getElementById("streakHeroSub");
      // Perfect-day streak is the headline; show-up streak is the gentle daily one.
      // Fall back to the per-habit max only if the derived endpoint didn't load.
      const perfect = streaks ? Number(streaks.perfectStreak || 0) : maxStreak(habits);
      const showUp  = streaks ? Number(streaks.showUpStreak  || 0) : maxStreak(habits);
      const total   = streaks ? Number(streaks.totalHabits || 0) : habits.length;
      const missing = streaks ? (streaks.missingToday || []).length : 0;
      const perfectToday = streaks ? !!streaks.perfectToday : false;

      if (numEl) numEl.textContent = perfect > 0 ? perfect : "0";
      if (subEl) {
        let lead;
        if (total === 0)         lead = "Add a habit to start your streak.";
        else if (perfect === 0)  lead = missing > 0
                                          ? `${missing} left today for your first perfect day.`
                                          : "One perfect day starts the streak.";
        else if (perfect < 7)    lead = `${perfect} perfect day${perfect === 1 ? "" : "s"}. Every habit, every day.`;
        else if (perfect < 30)   lead = `${perfect} perfect days straight. Untouchable.`;
        else                     lead = `${perfect} perfect days. This is who you are now.`;
        const showUpBit = showUp > 0
          ? `🔥 ${showUp}-day show-up streak`
          : `No show-up streak yet — one tick starts it`;
        const todayBit = total > 0
          ? (perfectToday ? ` · perfect today ✓` : ` · ${missing} left today`)
          : "";
        subEl.innerHTML = `${lead}<br><span style="color:var(--text-tertiary);">${showUpBit}${todayBit}</span>`;
      }
    }

    // Re-pull derived streaks after a tick so the hero updates live. The nudge is
    // intentionally NOT re-shown here — it pops at most once per day.
    async function refreshStreaks() {
      const st = await api("/habits/streaks");
      if (st) {
        streaks = st;
        updateStreakHero();
        // Perfect day reached → retire the nudge for the day.
        if (st.perfectToday) {
          const el = document.getElementById("habitNudge");
          if (el) el.style.display = "none";
        }
      }
    }

    // Pops at most once per calendar day, and only when something is still open
    // for a perfect day. Showing (or dismissing) sets the day flag so it won't
    // reappear until tomorrow.
    function maybeShowNudge() {
      const el = document.getElementById("habitNudge");
      if (!el || !streaks) return;
      const miss = streaks.missingToday || [];
      const dayKey = new Date().toLocaleDateString("en-CA"); // local YYYY-MM-DD
      const shownKey = `lifeos_habit_nudge_${dayKey}`;
      if (miss.length === 0 || localStorage.getItem(shownKey)) { el.style.display = "none"; return; }
      localStorage.setItem(shownKey, "1");
      const names = miss
        .map(m => `${m.emoji ? escapeHtml(m.emoji) + " " : ""}${escapeHtml(m.name || "Untitled")}`)
        .join(", ");
      el.innerHTML = `
        <div class="tile" style="padding:18px 22px;display:flex;align-items:center;gap:16px;
             background:linear-gradient(135deg,rgba(129,140,248,0.10),transparent 60%);border-color:rgba(129,140,248,0.20);">
          <div style="flex:1;min-width:0;">
            <div class="eyebrow" style="margin-bottom:6px;">${miss.length} to go for a perfect day</div>
            <p class="t-body" style="font-size:15px;">Still open today: <b>${names}</b></p>
          </div>
          <button class="btn-ghost" id="habitNudgeDismiss" style="font-size:13px;padding:8px 14px;flex-shrink:0;">Got it</button>
        </div>`;
      el.style.display = "block";
      document.getElementById("habitNudgeDismiss")
        ?.addEventListener("click", () => { el.style.display = "none"; });
    }

    // Build the "Scheduled today" block: care products + workouts due today.
    // These are read-only reminders surfaced from the Care/Workout pillars.
    function todaysPlanHTML() {
      const careToday    = allProducts.filter(p => isScheduledToday(p.days));
      const workoutToday = workouts.filter(w => isScheduledToday(w.days));
      const suppToday    = supplements.filter(s => isScheduledToday(s.days));
      if (!careToday.length && !workoutToday.length && !suppToday.length) return "";

      const dayName = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][todayDisplayIndex()];
      const remaining = workoutToday.filter(w => !isDoneToday(w.done, w.date)).length
                      + careToday.filter(p => !isDoneToday(p.done, p.doneDate)).length
                      + suppToday.filter(s => !isDoneToday(s.done, s.doneDate)).length;

      // kind: "workouts" | "products" — matches the toggle endpoint path.
      const row = (kind, id, done, icon, color, title, sub) => `
        <div data-action="plan-toggle" data-kind="${kind}" data-id="${id}"
          style="display:flex;align-items:center;gap:14px;padding:14px 22px;border-bottom:1px solid var(--line-hairline);cursor:pointer;transition:background 0.15s var(--ease-out);"
          onmouseenter="this.style.background='var(--fill-02)'" onmouseleave="this.style.background=''">
          <button class="habit-check" style="width:24px;height:24px;border-radius:50%;border:1.5px solid ${done ? "transparent" : "var(--line-strong)"};background:${done ? "var(--aurora-2)" : "transparent"};display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:all 0.2s var(--ease-out);pointer-events:none;">
            ${done ? `<svg width="12" height="12" viewBox="0 0 12 12"><path fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 6l3 3 5-6"/></svg>` : ""}
          </button>
          <span class="material-symbols-outlined" style="font-size:20px;color:${color};flex-shrink:0;">${icon}</span>
          <div style="flex:1;min-width:0;">
            <div style="font-size:14px;font-weight:500;color:${done ? "var(--text-tertiary)" : "var(--text-primary)"};text-decoration:${done ? "line-through" : "none"};">${escapeHtml(title)}</div>
            ${sub ? `<div class="t-meta" style="margin-top:2px;">${escapeHtml(sub)}</div>` : ""}
          </div>
        </div>`;

      return `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 22px;background:var(--fill-02);border-top:1px solid var(--line-strong);border-bottom:1px solid var(--line-hairline);">
          <div class="eyebrow">Scheduled today · ${dayName}</div>
          <span class="t-meta">${remaining} left</span>
        </div>
        ${workoutToday.map(w => row("workouts", w.id, isDoneToday(w.done, w.date),
            "fitness_center", "var(--aurora-1)", w.name || "Workout",
            `Workout${w.sets ? " · " + w.sets + " sets" : ""}${w.reps ? " × " + w.reps + " reps" : ""}`)).join("")}
        ${careToday.map(p => row("products", p.id, isDoneToday(p.done, p.doneDate),
            "spa", (p.category === "hair" ? "#34d399" : "#a5b4fc"),
            p.name || "Product",
            `${(p.category === "hair" ? "Hair" : "Skin")}${p.ampm ? " · " + p.ampm : ""}${p.dose ? " · " + p.dose : ""}`)).join("")}
        ${suppToday.map(s => row("supplements", s.id, isDoneToday(s.done, s.doneDate),
            "medication", "#fbbf24", s.name || "Supplement",
            `Supplement${s.timing ? " · " + s.timing : ""}${s.dose ? " · " + s.dose : ""}`)).join("")}`;
    }

    function renderHabits() {
      const list  = document.getElementById("habitList");
      const count = document.getElementById("habitsCount");
      if (count) count.textContent = `${habits.length} tracked`;
      if (!habits.length) {
        list.innerHTML = `
          <div class="empty-state">
            <span class="material-symbols-outlined empty-state-icon">track_changes</span>
            <h3 class="empty-state-title">No habits yet</h3>
            <p class="empty-state-body">Track what matters. Show up every day.</p>
            <button class="btn-primary empty-state-action" data-action="habit-new">Add your first habit</button>
          </div>` + todaysPlanHTML();
        return;
      }
      const todayServerIdx = todayServerIndex();
      list.innerHTML = habits.map(h => {
        const hist = (h.weeklyHistory || "0000000").padEnd(7, "0");
        const doneToday = hist[todayServerIdx] === "1";
        const streak = Number(h.currentStreak || 0);
        // "Never miss twice" — offer a repair when yesterday was missed.
        // Only when yesterday is in the current week (today isn't Sunday) so
        // the missed bit is verifiable, and the 3/month cap isn't spent.
        const regensLeft = 3 - Number(h.monthlyRegenerations || 0);
        const yesterdayIdx = (todayServerIdx + 6) % 7;
        const canRepair = todayServerIdx !== 0 && hist[yesterdayIdx] === "0" && regensLeft > 0;
        return `
          <div data-action="habit-toggle" data-habit-id="${h.id}"
            style="display:flex;align-items:center;gap:16px;padding:18px 22px;border-bottom:1px solid var(--line-hairline);cursor:pointer;transition:background 0.15s var(--ease-out);"
            onmouseenter="this.style.background='var(--fill-02)'" onmouseleave="this.style.background=''">
            <button class="habit-check" style="width:24px;height:24px;border-radius:50%;border:1.5px solid ${doneToday ? "transparent" : "var(--line-strong)"};background:${doneToday ? "var(--aurora-2)" : "transparent"};display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:all 0.2s var(--ease-out);pointer-events:none;">
              ${doneToday ? `<svg width="12" height="12" viewBox="0 0 12 12"><path fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 6l3 3 5-6"/></svg>` : ""}
            </button>
            <span class="material-symbols-outlined" style="font-size:20px;color:var(--aurora-1);flex-shrink:0;">track_changes</span>
            <div style="flex:1;min-width:0;">
              <div style="font-size:15px;font-weight:500;color:${doneToday ? "var(--text-tertiary)" : "var(--text-primary)"};text-decoration:${doneToday ? "line-through" : "none"};">
                ${escapeHtml(h.name || "Untitled")}
              </div>
              <div style="display:flex;gap:4px;margin-top:8px;">
                ${DAY_LABELS.map((d, i) => {
                  // Labels are Mon-first; weeklyHistory is Sun=0…Sat=6 —
                  // map the label position to the server index.
                  const serverIdx = (i + 1) % 7;
                  const on = hist[serverIdx] === "1";
                  return `
                  <span style="display:flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:4px;background:${on ? "rgba(129,140,248,0.55)" : "var(--fill-06)"};font-size:9px;font-weight:500;color:${on ? "white" : "var(--text-tertiary)"};${serverIdx === todayServerIdx ? "outline:1px solid var(--text-primary);outline-offset:1px;" : ""}">${d}</span>`;
                }).join("")}
              </div>
            </div>
            <div style="text-align:right;flex-shrink:0;">
              ${streak > 0 ? `<div class="t-num" style="font-size:18px;color:var(--aurora-1);">${streak}<span style="font-size:11px;color:var(--text-tertiary);font-weight:400;letter-spacing:0.05em;"> d</span></div>` : `<div class="t-meta">—</div>`}
              <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:2px;">
                ${canRepair ? `<button data-action="habit-regen" data-habit-id="${h.id}" class="btn-link" style="font-size:11px;color:var(--warning);" title="Mark yesterday done — never miss twice (${regensLeft} left this month)">↻ Repair</button>` : ""}
                <button data-action="habit-delete" data-habit-id="${h.id}" class="btn-link" style="font-size:11px;color:var(--text-tertiary);">Delete</button>
              </div>
            </div>
          </div>`;
      }).join("") + todaysPlanHTML();
    }

    // ── PILLAR RENDERERS ──────────────────────────────────────────────
    function renderPillar(name) {
      activePillar = name;
      document.querySelectorAll(".pillar-tab").forEach(b => {
        const a = b.getAttribute("data-pillar") === name;
        b.style.background = a ? "var(--fill-10)" : "transparent";
        b.style.color      = a ? "var(--text-primary)"   : "var(--text-secondary)";
      });
      const panel = document.getElementById("pillarPanel");
      if      (name === "workout")     panel.innerHTML = renderWorkoutPanel();
      else if (name === "food")        panel.innerHTML = renderFoodPanel();
      else if (name === "care")        panel.innerHTML = renderCarePanel();
      else if (name === "supplements") panel.innerHTML = renderSupplementPanel();
      else if (name === "junk")        panel.innerHTML = renderJunkPanel();
      else if (name === "body")        panel.innerHTML = renderBodyPanel();

      // Soft fade when switching pillars (restart the animation each time)
      panel.style.animation = "none";
      void panel.offsetWidth;
      panel.style.animation = "fade-in-up 0.35s var(--ease-out)";

      // Wire food NL parser after render
      if (name === "food") wireFoodParser();
    }

    function renderWorkoutPanel() {
      const todayIdx = todayDisplayIndex();
      const scheduledToday = workouts.filter(w => isScheduledToday(w.days));
      return `
        <div class="tile tile-lg">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;">
            <div>
              <div class="eyebrow" style="margin-bottom:6px;">Scheduled today</div>
              <div class="t-num" style="font-size:36px;">${scheduledToday.length}</div>
            </div>
            <button class="btn-primary" data-pillar-add="workout">+ Add workout</button>
          </div>
          ${workouts.length ? `
            <div style="border-top:1px solid var(--line-hairline);padding-top:14px;display:flex;flex-direction:column;gap:6px;">
              ${workouts.map(w => {
                const idxs = parseDays(w.days);
                return `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;${isScheduledToday(w.days) ? "" : "opacity:0.5;"}">
                  <div style="min-width:0;">
                    <div style="font-size:14px;font-weight:500;color:var(--text-primary);">${escapeHtml(w.name || "Workout")}</div>
                    <div class="t-meta" style="margin-top:2px;">${escapeHtml(String(w.sets || "—"))} sets${w.reps ? " × " + escapeHtml(String(w.reps)) + " reps" : ""}</div>
                    <div style="display:flex;gap:4px;margin-top:8px;">
                      ${DAY_LABELS.map((d, i) => `<span style="display:flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:3px;background:${idxs.includes(i) ? "rgba(129,140,248,0.55)" : "var(--fill-04)"};font-size:8px;font-weight:500;color:${idxs.includes(i) ? "white" : "var(--text-tertiary)"};${i === todayIdx ? "outline:1px solid var(--text-primary);outline-offset:1px;" : ""}">${d}</span>`).join("")}
                    </div>
                  </div>
                  <div style="display:flex;gap:10px;align-items:center;flex-shrink:0;">
                    <button data-action="pillar-edit" data-kind="workouts" data-id="${w.id}" data-json='${JSON.stringify({name:w.name,sets:w.sets,reps:w.reps,days:w.days})}' class="btn-link" style="font-size:11px;color:var(--aurora-1);">Edit</button>
                    <button data-action="pillar-delete" data-kind="workouts" data-id="${w.id}" class="btn-link" style="font-size:11px;color:var(--text-tertiary);">Remove</button>
                  </div>
                </div>`; }).join("")}
            </div>
          ` : `<p class="t-meta" style="text-align:center;padding:18px;">No workouts yet. Add one and pick which days.</p>`}
        </div>`;
    }

    function renderFoodPanel() {
      const todays = foods.filter(isToday);
      const stats  = getBodyStats();
      const bmr    = calcBMR(stats.weight, stats.height, stats.age, stats.sex);
      const tdeeObj = calcTDEEMedical(bmr, stats.activity, stats.conditions || [], stats.medications || [], stats.goal);
      const tdee   = tdeeObj?.tdee || null;

      // Parse each food entry using NL parser
      let totalKcal = 0;
      const foodRows = todays.map(f => {
        const raw = f.name + (f.qty && f.qty !== "—" ? " " + f.qty : "");
        const parsed = parseNaturalFood(raw);
        totalKcal += parsed.total;
        return { food: f, parsed };
      });

      const ratio = tdee ? Math.min(120, Math.round((totalKcal / tdee) * 100)) : 0;
      const net   = tdee ? tdee - totalKcal : null;
      const ratioColor = ratio > 100 ? "#fb7185" : ratio > 85 ? "#fbbf24" : "var(--aurora-1)";

      return `
        <div class="tile tile-lg">
          <!-- Header row with NL log button -->
          <div style="display:flex;align-items:start;justify-content:space-between;margin-bottom:18px;gap:16px;flex-wrap:wrap;">
            <div>
              <div class="eyebrow" style="margin-bottom:6px;">Calories in today</div>
              <div style="display:flex;align-items:baseline;gap:8px;">
                <div class="t-num" style="font-size:36px;">${totalKcal}</div>
                <span style="font-size:14px;color:var(--text-tertiary);font-weight:400;">kcal</span>
                ${tdee ? `<span style="font-size:13px;color:${ratioColor};font-weight:500;">/ ${tdee}</span>` : ""}
              </div>
              ${tdee ? `
                <div class="t-meta" style="margin-top:6px;">
                  ${net >= 0
                    ? `<span style="color:#34d399;">▾ ${net} kcal remaining</span>`
                    : `<span style="color:#fb7185;">▴ ${Math.abs(net)} kcal over</span>`}
                  ${tdeeObj?.notes?.length ? `· <span style="color:var(--text-tertiary);font-size:11px;">Medical adjustment active</span>` : ""}
                </div>
              ` : `<div class="t-meta" style="margin-top:6px;color:var(--aurora-1);cursor:pointer;" id="foodSetupPrompt">⚙ Set up profile for calorie target →</div>`}
            </div>
            <button class="btn-primary" data-pillar-add="food">+ Log food</button>
          </div>

          ${tdee ? `
            <div style="background:var(--fill-04);border-radius:999px;height:6px;margin-bottom:18px;overflow:hidden;">
              <div style="height:100%;border-radius:999px;width:${ratio}%;background:${ratio > 100 ? "#fb7185" : "linear-gradient(90deg, var(--aurora-2), var(--aurora-1))"};transition:width 1s var(--ease-out);max-width:100%;"></div>
            </div>
          ` : ""}

          <!-- NL Food input (inline quick log) -->
          <div style="background:var(--fill-03);border:1px solid var(--fill-08);border-radius:16px;padding:16px;margin-bottom:18px;">
            <div style="font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--text-tertiary);margin-bottom:10px;">Quick log — type naturally</div>
            <div style="display:flex;gap:10px;align-items:start;flex-wrap:wrap;">
              <textarea id="foodNlInput" placeholder='e.g. "2 small samosas, 1 cup chai, half plate poha"'
                style="flex:1;min-width:200px;background:var(--fill-04);border:1px solid var(--fill-08);border-radius:12px;padding:12px 14px;color:var(--text-primary);font-size:14px;font-family:inherit;outline:none;resize:none;min-height:52px;line-height:1.5;color-scheme:dark;"
                rows="2"></textarea>
              <button id="foodNlAdd" class="btn-primary" style="padding:12px 18px;font-size:13px;flex-shrink:0;">Log</button>
            </div>
            <div id="foodNlPreview" style="margin-top:10px;display:none;"></div>
          </div>

          <!-- Today's food list -->
          ${foodRows.length ? `
            <div style="border-top:1px solid var(--line-hairline);padding-top:14px;display:flex;flex-direction:column;gap:4px;">
              ${foodRows.map(({ food: f, parsed }) => `
                <div style="display:flex;justify-content:space-between;align-items:start;padding:10px 0;border-bottom:1px solid var(--line-hairline);">
                  <div style="flex:1;min-width:0;">
                    <div style="font-size:14px;font-weight:500;color:var(--text-primary);">${escapeHtml(f.name || "—")}</div>
                    <div style="display:flex;gap:8px;align-items:center;margin-top:4px;flex-wrap:wrap;">
                      <span style="font-size:12px;color:var(--text-tertiary);">${f.qty || ""}</span>
                      <span style="font-size:12px;font-weight:600;color:var(--aurora-1);">${parsed.total} kcal</span>
                      ${parsed.confidence === "medium" ? `<span style="font-size:10px;padding:1px 7px;border-radius:999px;background:rgba(251,191,36,0.15);color:#fbbf24;">varies</span>` : ""}
                      ${parsed.confidence === "low" ? `<span style="font-size:10px;padding:1px 7px;border-radius:999px;background:rgba(251,113,133,0.15);color:#fb7185;">unrecognised</span>` : ""}
                    </div>
                  </div>
                  <div style="display:flex;gap:10px;align-items:center;flex-shrink:0;padding-left:12px;">
                    <button data-action="pillar-delete" data-kind="foods" data-id="${f.id}" class="btn-link" style="font-size:11px;color:var(--text-tertiary);">Remove</button>
                  </div>
                </div>`).join("")}
            </div>
          ` : `<p class="t-meta" style="text-align:center;padding:18px;">No food logged today. Try the quick log above.</p>`}
        </div>`;
    }

    function wireFoodParser() {
      const input   = document.getElementById("foodNlInput");
      const preview = document.getElementById("foodNlPreview");
      const addBtn  = document.getElementById("foodNlAdd");

      // Setup prompt → open onboarding
      document.getElementById("foodSetupPrompt")?.addEventListener("click", () => {
        openOnboarding(() => { loadAll(); });
      });

      let parseTimeout = null;
      input?.addEventListener("input", () => {
        clearTimeout(parseTimeout);
        parseTimeout = setTimeout(() => {
          const val = input.value.trim();
          if (!val) { preview.style.display = "none"; return; }
          const result = parseNaturalFood(val);
          if (!result.items.length) { preview.style.display = "none"; return; }

          const confColor = { high: "#34d399", medium: "#fbbf24", low: "#fb7185" };
          preview.style.display = "block";
          preview.innerHTML = `
            <div style="border-top:1px solid var(--fill-06);padding-top:10px;">
              ${result.items.map(item => `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;">
                  <span style="font-size:13px;color:var(--text-secondary);">${escapeHtml(item.displayName || item.name)}</span>
                  <div style="display:flex;gap:8px;align-items:center;">
                    ${item.kcal > 0 ? `<span style="font-size:13px;font-weight:600;color:${confColor[item.confidence]};">${item.kcal} kcal</span>` : `<span style="font-size:11px;color:#fb7185;">unknown</span>`}
                  </div>
                </div>
              `).join("")}
              <div style="border-top:1px solid var(--fill-06);padding-top:8px;margin-top:6px;display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:12px;color:var(--text-tertiary);">Total</span>
                <span style="font-size:15px;font-weight:700;color:var(--text-primary);">${result.total} kcal</span>
              </div>
              ${result.items.some(i => i.note) ? `<div style="font-size:11px;color:#fbbf24;margin-top:6px;">⚠ Some items vary by preparation — tap to adjust if needed.</div>` : ""}
            </div>`;
        }, 300);
      });

      addBtn?.addEventListener("click", async () => {
        const val = input.value.trim();
        if (!val) return;
        const result = parseNaturalFood(val);
        if (!result.items.length) return;

        addBtn.disabled = true;
        addBtn.textContent = "Saving…";

        // Log each item as a separate food entry
        for (const item of result.items) {
          if (item.kcal === 0 && item.confidence === "low") continue;
          await api("/foods", "POST", {
            name: item.name || item.displayName,
            qty:  `${item.qty}${item.unit ? " " + item.unit : ""}`,
            date: new Date().toISOString(),
          });
        }

        input.value = "";
        preview.style.display = "none";
        addBtn.disabled = false;
        addBtn.textContent = "Log";
        foods = await api("/foods") || foods;
        renderPillar("food");
        renderAll();
        showUndoToast(`Logged ${result.total} kcal ✓`);
      });

      // Enter to submit (shift+enter = new line)
      input?.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); addBtn?.click(); }
      });
    }

    function renderCarePanel() {
      // Skin + Hair live together in one "Care" section — no split.
      const items = allProducts.slice();
      const todayIdx = todayDisplayIndex();
      const todays = items.filter(p => isScheduledToday(p.days));
      const catBadge = (cat) => {
        const c = (cat || "skin") === "hair" ? "hair" : "skin";
        const label = c === "hair" ? "Hair" : "Skin";
        const color = c === "hair" ? "rgba(52,211,153,0.18)" : "rgba(129,140,248,0.18)";
        const text  = c === "hair" ? "#34d399" : "#a5b4fc";
        return `<span style="padding:2px 8px;background:${color};border-radius:6px;font-size:10px;letter-spacing:0.04em;color:${text};">${label}</span>`;
      };
      return `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:24px;">
          <div class="tile is-magnetic" style="padding:24px;">
            <div class="eyebrow" style="margin-bottom:8px;">Today's routine</div>
            <div class="t-num" style="font-size:32px;">${todays.length}<span style="font-size:13px;color:var(--text-tertiary);font-weight:400;"> products</span></div>
            <p class="t-meta" style="margin-top:6px;">Scheduled for ${["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][todayIdx]}.</p>
          </div>
          <div class="tile is-magnetic" style="padding:24px;display:flex;flex-direction:column;justify-content:space-between;">
            <div>
              <div class="eyebrow" style="margin-bottom:8px;">Care stack</div>
              <div class="t-num" style="font-size:32px;">${items.length}</div>
            </div>
            <button class="btn-primary" data-pillar-add="skin" style="width:fit-content;margin-top:14px;">+ Add product</button>
          </div>
        </div>
        ${items.length ? `
          <div class="tile" style="padding:0;overflow:hidden;">
            ${items.map(p => {
              const pidxs = parseDays(p.days);
              return `
                <div style="display:flex;align-items:center;gap:14px;padding:18px 22px;border-bottom:1px solid var(--line-hairline);">
                  <div style="flex:1;min-width:0;">
                    <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;flex-wrap:wrap;">
                      <span style="font-size:14px;font-weight:500;color:var(--text-primary);">${escapeHtml(p.name || "Product")}</span>
                      ${catBadge(p.category)}
                      ${p.ampm ? `<span style="padding:2px 8px;background:var(--fill-06);border-radius:6px;font-size:10px;letter-spacing:0.06em;color:var(--text-secondary);">${escapeHtml(p.ampm)}</span>` : ""}
                    </div>
                    <div class="t-meta">${escapeHtml(p.dose || "—")}</div>
                    <div style="display:flex;gap:4px;margin-top:8px;">
                      ${DAY_LABELS.map((d, i) => `<span style="display:flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:3px;background:${pidxs.includes(i) ? "rgba(129,140,248,0.55)" : "var(--fill-04)"};font-size:8px;font-weight:500;color:${pidxs.includes(i) ? "white" : "var(--text-tertiary)"};${i === todayIdx ? "outline:1px solid var(--text-primary);outline-offset:1px;" : ""}">${d}</span>`).join("")}
                    </div>
                  </div>
                  <div style="display:flex;gap:10px;align-items:center;flex-shrink:0;">
                    <button data-action="pillar-edit" data-kind="products" data-id="${p.id}" data-json='${JSON.stringify({name:p.name,dose:p.dose,ampm:p.ampm,days:p.days,category:p.category})}' class="btn-link" style="font-size:11px;color:var(--aurora-1);">Edit</button>
                    <button data-action="pillar-delete" data-kind="products" data-id="${p.id}" class="btn-link" style="font-size:11px;color:var(--text-tertiary);">Remove</button>
                  </div>
                </div>`;
            }).join("")}
          </div>
        ` : `<div class="tile" style="text-align:center;padding:48px;color:var(--text-tertiary);">No products yet. Add your first skin or hair product.</div>`}`;
    }

    function renderSupplementPanel() {
      return `
        <div class="tile tile-lg">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;">
            <div>
              <div class="eyebrow" style="margin-bottom:6px;">Stack</div>
              <div class="t-num" style="font-size:36px;">${supplements.length}</div>
            </div>
            <button class="btn-primary" data-pillar-add="supplements">+ Add supplement</button>
          </div>
          ${supplements.length ? `
            <div style="border-top:1px solid var(--line-hairline);padding-top:14px;display:flex;flex-direction:column;gap:6px;">
              ${supplements.map(s => `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;">
                  <div>
                    <div style="font-size:14px;font-weight:500;color:var(--text-primary);">${escapeHtml(s.name)}</div>
                    <div class="t-meta" style="margin-top:2px;">${escapeHtml(s.dose || "—")} · ${escapeHtml(s.timing || s.ampm || "Morning")} · ${escapeHtml(daysSummary(s.days))}</div>
                  </div>
                  <div style="display:flex;gap:10px;align-items:center;">
                    <button data-action="pillar-edit" data-kind="supplements" data-id="${s.id}" data-json='${JSON.stringify({name:s.name,dose:s.dose,timing:s.timing||s.ampm||"Morning",days:s.days})}' class="btn-link" style="font-size:11px;color:var(--aurora-1);">Edit</button>
                    <button data-action="pillar-delete" data-kind="supplements" data-id="${s.id}" class="btn-link" style="font-size:11px;color:var(--text-tertiary);">Remove</button>
                  </div>
                </div>`).join("")}
            </div>
          ` : `<p class="t-meta" style="text-align:center;padding:18px;">Nothing in the stack yet.</p>`}
        </div>`;
    }

    function renderJunkPanel() {
      const todays = junkItems.filter(isToday);
      const totalKcal = todays.reduce((s, j) => s + (j.kcal || 0), 0);
      const historyCount = junkItems.length - todays.length;
      return `
        <div class="tile tile-lg">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;">
            <div>
              <div class="eyebrow" style="margin-bottom:6px;">Junk logged today</div>
              <div class="t-num" style="font-size:36px;">${totalKcal} <span style="font-size:14px;color:var(--text-tertiary);font-weight:400;">kcal</span></div>
            </div>
            <button class="btn-primary" data-pillar-add="junk">+ Log junk</button>
          </div>
          ${todays.length ? `
            <div style="border-top:1px solid var(--line-hairline);padding-top:14px;display:flex;flex-direction:column;gap:6px;">
              ${todays.map(j => `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;">
                  <div>
                    <div style="font-size:14px;font-weight:500;color:var(--text-primary);">${escapeHtml(j.name || "—")}</div>
                    <div class="t-meta" style="margin-top:2px;">${j.kcal || 0} kcal${j.recovery ? " · " + escapeHtml(j.recovery) : ""}</div>
                  </div>
                  <div style="display:flex;gap:10px;align-items:center;">
                    <button data-action="pillar-edit" data-kind="junk" data-id="${j.id}" data-json='${JSON.stringify({name:j.name,kcal:j.kcal,recovery:j.recovery,time:j.time})}' class="btn-link" style="font-size:11px;color:var(--aurora-1);">Edit</button>
                    <button data-action="pillar-delete" data-kind="junk" data-id="${j.id}" class="btn-link" style="font-size:11px;color:var(--text-tertiary);">Remove</button>
                  </div>
                </div>`).join("")}
            </div>
          ` : `<p class="t-meta" style="text-align:center;padding:18px;">No junk logged today. Good job.</p>`}
          ${historyCount > 0 ? `<p class="t-meta" style="margin-top:14px;padding-top:10px;border-top:1px solid var(--line-hairline);">+${historyCount} entr${historyCount !== 1 ? "ies" : "y"} from previous days.</p>` : ""}
        </div>`;
    }

    function renderBodyPanel() {
      const s    = getBodyStats();
      const bmr  = calcBMR(s.weight, s.height, s.age, s.sex);
      const tdeeObj = calcTDEEMedical(bmr, s.activity, s.conditions || [], s.medications || [], s.goal);
      const tdee = tdeeObj?.tdee || null;
      const bmi  = calcBMI(s.weight, s.height);

      const goalLabel  = { lose: "🔥 Fat loss (−500 kcal)", maintain: "⚖️ Maintenance", gain: "💪 Muscle gain (+300 kcal)" };
      const goalColors = { lose: "#fb7185", maintain: "#60a5fa", gain: "#34d399" };

      return `
        <!-- Three readouts — merged into a single connected tile, iOS Health-style -->
        <div class="tile" style="display:grid;grid-template-columns:repeat(3,1fr);padding:0;margin-bottom:12px;overflow:hidden;">
          <div style="padding:22px;border-right:1px solid var(--line-hairline);">
            <div class="eyebrow" style="margin-bottom:8px;">BMI</div>
            <div class="t-num" style="font-size:36px;">${bmi ?? "—"}</div>
            <p class="t-meta" style="margin-top:6px;">${bmiLabel(bmi)}</p>
          </div>
          <div style="padding:22px;border-right:1px solid var(--line-hairline);">
            <div class="eyebrow" style="margin-bottom:8px;">BMR</div>
            <div class="t-num" style="font-size:36px;">${bmr ?? "—"}<span style="font-size:13px;color:var(--text-tertiary);font-weight:400;"> kcal</span></div>
            <p class="t-meta" style="margin-top:6px;">At rest, baseline burn.</p>
          </div>
          <div style="padding:22px;">
            <div class="eyebrow" style="margin-bottom:8px;">Target</div>
            <div class="t-num" style="font-size:36px;">${tdee ?? "—"}<span style="font-size:13px;color:var(--text-tertiary);font-weight:400;"> kcal</span></div>
            <p class="t-meta" style="margin-top:6px;">${s.goal ? (goalLabel[s.goal] || "Daily target") : "Set your goal."}</p>
          </div>
        </div>

        ${tdeeObj?.notes?.length ? `
          <div style="background:rgba(129,140,248,0.08);border:1px solid rgba(129,140,248,0.2);border-radius:14px;padding:14px 18px;margin-bottom:20px;">
            <div style="font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#818cf8;margin-bottom:8px;">Medical adjustments active</div>
            ${tdeeObj.notes.map(n => `<div style="font-size:13px;color:var(--text-secondary);margin-bottom:4px;">· ${n}</div>`).join("")}
            <div style="font-size:12px;color:var(--text-tertiary);margin-top:8px;">Base TDEE: ${tdeeObj.baseTdee} kcal → Adjusted to: ${tdeeObj.tdee} kcal</div>
          </div>
        ` : ""}

        <!-- Form -->
        <div class="tile tile-lg">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;">
            <div class="eyebrow">Your stats</div>
            <button class="btn-primary" style="font-size:12px;padding:8px 16px;" id="bodyFullSetupBtn">Full setup wizard</button>
          </div>
          <form id="bodyForm" style="display:grid;grid-template-columns:repeat(2,1fr);gap:14px;">
            <div>
              <label class="field-label">Height (cm)</label>
              <input name="height" type="number" min="0" step="1" class="field" value="${s.height || ""}" placeholder="175"/>
            </div>
            <div>
              <label class="field-label">Weight (kg)</label>
              <input name="weight" type="number" min="0" step="0.1" class="field" value="${s.weight || ""}" placeholder="70"/>
            </div>
            <div>
              <label class="field-label">Age</label>
              <input name="age" type="number" min="0" step="1" class="field" value="${s.age || ""}" placeholder="25"/>
            </div>
            <div>
              <label class="field-label">Sex</label>
              <select name="sex" class="field" style="appearance:none;color-scheme:dark;">
                <option value="male"   ${s.sex === "male"   ? "selected" : ""}>Male</option>
                <option value="female" ${s.sex === "female" ? "selected" : ""}>Female</option>
              </select>
            </div>
            <div style="grid-column:1/-1;">
              <label class="field-label">Activity level</label>
              <select name="activity" class="field" style="appearance:none;color-scheme:dark;">
                ${[["sedentary","Sedentary — desk job"],["light","Light — 1-3×/week"],["moderate","Moderate — 3-5×/week"],["active","Active — 6-7×/week"],["athlete","Athlete — 2× daily"]].map(([v,l]) => `<option value="${v}" ${s.activity === v ? "selected" : ""}>${l}</option>`).join("")}
              </select>
            </div>
            <div style="grid-column:1/-1;">
              <label class="field-label">Goal</label>
              <div style="display:flex;gap:8px;">
                ${[["lose","🔥 Lose fat"],["maintain","⚖️ Maintain"],["gain","💪 Build muscle"]].map(([v,l]) => `
                  <label style="flex:1;text-align:center;padding:10px 6px;border:1px solid ${s.goal===v ? goalColors[v] : "var(--line-hairline)"};border-radius:var(--r-sm);cursor:pointer;font-size:12px;font-weight:500;background:${s.goal===v ? goalColors[v]+"18" : "transparent"};transition:all 0.15s;">
                    <input type="radio" name="goal" value="${v}" ${s.goal===v ? "checked" : ""} style="display:none;">
                    ${l}
                  </label>
                `).join("")}
              </div>
            </div>

            <!-- Conditions summary -->
            ${s.conditions?.length ? `
              <div style="grid-column:1/-1;background:rgba(129,140,248,0.06);border:1px solid rgba(129,140,248,0.15);border-radius:12px;padding:12px 14px;">
                <div style="font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#818cf8;margin-bottom:6px;">Medical conditions on file</div>
                <div style="font-size:13px;color:var(--text-secondary);">${s.conditions.map(c => c.replace(/_/g," ")).join(", ")}</div>
                ${s.medications?.length ? `<div style="font-size:12px;color:var(--text-tertiary);margin-top:4px;">Medications: ${s.medications.map(m => m.replace(/_/g," ")).join(", ")}</div>` : ""}
                <button type="button" id="bodyEditConditions" class="btn-link" style="font-size:11px;color:var(--aurora-1);margin-top:8px;">Edit via setup wizard →</button>
              </div>
            ` : `
              <div style="grid-column:1/-1;">
                <button type="button" id="bodyAddConditions" class="btn-ghost" style="width:100%;text-align:center;padding:12px;font-size:13px;">+ Add medical conditions (diabetes, thyroid, PCOS…)</button>
              </div>
            `}

            <div style="grid-column:1/-1;display:flex;gap:8px;">
              <button type="submit" class="btn-primary">Save stats</button>
              ${s.weight ? `<button type="button" data-action="body-clear" class="btn-ghost">Clear</button>` : ""}
            </div>
          </form>
        </div>`;
    }

    // ── MODALS ────────────────────────────────────────────────────────
    const habitModal  = document.getElementById("habitModal");
    const habitForm   = document.getElementById("habitForm");
    const pillarModal = document.getElementById("pillarModal");
    const pillarForm  = document.getElementById("pillarForm");

    const openHabit = () => {
      habitModal.dataset.open = "true";
      habitModal.removeAttribute("aria-hidden");
      habitModal.removeAttribute("inert");
      setTimeout(() => {
        document.getElementById("habitName")?.focus({ preventScroll: true });
        // Type toggle (Habit / Workout) — highlight + show/hide the days block
        const typeToggle = document.getElementById("habitTypeToggle");
        const daysBlock  = document.getElementById("habitDaysBlock");
        const typeHint   = document.getElementById("habitTypeHint");
        const submitBtn  = habitForm.querySelector('button[type="submit"]');
        if (typeToggle) {
          const radios = typeToggle.querySelectorAll('input[name="habitType"]');
          const applyType = () => {
            radios.forEach(rr => {
              const lbl = rr.closest("label"); if (!lbl) return;
              if (rr.checked) { lbl.style.background = "var(--text-primary)"; lbl.style.color = "var(--bg-canvas)"; lbl.style.borderColor = "transparent"; }
              else            { lbl.style.background = "transparent";       lbl.style.color = "var(--text-secondary)"; lbl.style.borderColor = "var(--line-hairline)"; }
            });
            const isWorkout = typeToggle.querySelector('input[name="habitType"]:checked')?.value === "workout";
            if (daysBlock) daysBlock.style.display = isWorkout ? "none" : "";
            if (typeHint)  typeHint.textContent = isWorkout ? "Logged to your workouts for today." : "Tracked as a recurring habit.";
            if (submitBtn) submitBtn.textContent = isWorkout ? "Log workout" : "Add habit";
          };
          radios.forEach(r => r.addEventListener("change", applyType));
          applyType();
        }
        const picker = document.getElementById("habitDaysPicker");
        const hidden = document.getElementById("habitDaysHidden");
        const label  = document.getElementById("habitDaysLabel");
        if (!picker) return;
        let active = new Set([0,1,2,3,4,5,6]);
        hidden.value = "7";
        const updateLabel = () => {
          const cnt = active.size;
          if (label) label.textContent = cnt === 7 ? "Every day · 7 days/week" : cnt === 0 ? "Select at least one day" : `${cnt} day${cnt > 1 ? "s" : ""}/week`;
        };
        picker.querySelectorAll("[data-habit-day]").forEach(b => {
          b.style.background = "rgba(129,140,248,0.45)"; b.style.color = "white"; b.style.borderColor = "transparent";
          const fresh = b.cloneNode(true); b.parentNode.replaceChild(fresh, b);
          fresh.addEventListener("click", () => {
            const idx = parseInt(fresh.getAttribute("data-habit-day"), 10);
            if (active.has(idx)) { active.delete(idx); fresh.style.background = "transparent"; fresh.style.color = "var(--text-tertiary)"; fresh.style.borderColor = "var(--line-soft)"; }
            else                 { active.add(idx);    fresh.style.background = "rgba(129,140,248,0.45)"; fresh.style.color = "white"; fresh.style.borderColor = "transparent"; }
            hidden.value = active.size.toString(); updateLabel();
          });
        });
        updateLabel();
      }, 60);
    };
    const closeHabit = () => {
      if (habitModal.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      habitModal.setAttribute("inert", "");
      habitModal.dataset.open = "false";
      habitForm.reset();
    };

    let pillarMode = "workout";
    // Unambiguous day-of-week picker. Selection stored as comma-joined FULL_DAYS
    // codes (e.g. "Mon,Wed,Fri") in the hidden #daysHidden input.
    function daysPickerHTML(days) {
      const sel = new Set(parseDays(days));
      return `
        <div><label class="field-label">Days</label>
          <div id="daysPicker" style="display:flex;gap:6px;">
            ${DAY_LABELS.map((d, i) => {
              const on = sel.has(i);
              return `<button type="button" data-day-idx="${i}" class="day-pip" style="flex:1;height:36px;border-radius:10px;border:1px solid var(--line-hairline);background:${on ? "rgba(129,140,248,0.55)" : "transparent"};color:${on ? "white" : "var(--text-tertiary)"};font-size:12px;font-weight:600;cursor:pointer;transition:all 0.15s var(--ease-out);">${d}</button>`;
            }).join("")}
          </div>
          <input type="hidden" name="days" id="daysHidden" value="${[...sel].sort((a, b) => a - b).map(i => FULL_DAYS[i]).join(",")}"/>
          <div id="daysLabel" style="margin-top:6px;font-size:11px;color:var(--text-tertiary);">${daysSummary([...sel])}</div>
        </div>`;
    }
    function wireDaysPicker() {
      const picker = document.getElementById("daysPicker");
      const hidden = document.getElementById("daysHidden");
      const lbl    = document.getElementById("daysLabel");
      if (!picker || !hidden) return;
      const active = new Set(parseDays(hidden.value));
      const sync = () => {
        const arr = [...active].sort((a, b) => a - b);
        hidden.value = arr.map(i => FULL_DAYS[i]).join(",");
        if (lbl) lbl.textContent = daysSummary(arr);
      };
      picker.querySelectorAll(".day-pip").forEach(b => {
        b.addEventListener("click", () => {
          const i = parseInt(b.getAttribute("data-day-idx"), 10);
          if (active.has(i)) { active.delete(i); b.style.background = "transparent"; b.style.color = "var(--text-tertiary)"; }
          else               { active.add(i);    b.style.background = "rgba(129,140,248,0.55)"; b.style.color = "white"; }
          sync();
        });
      });
      sync();
    }

    function openPillar(mode, prefillDays) {
      pillarMode = mode;
      const titles = { workout:"Log workout", food:"Log food", supplements:"Add supplement", skin:"Add skin product", hair:"Add hair product", junk:"Log junk" };
      document.getElementById("pillarModalTitle").textContent = titles[mode] || "Add";
      const extra = document.getElementById("pillarExtra");

      if (mode === "workout") {
        extra.innerHTML = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;"><div><label class="field-label">Sets</label><input name="sets" type="number" class="field" placeholder="3"/></div><div><label class="field-label">Reps</label><input name="reps" type="number" class="field" placeholder="10"/></div></div>` + daysPickerHTML(prefillDays);
      } else if (mode === "food") {
        extra.innerHTML = `
          <div style="background:rgba(129,140,248,0.06);border:1px solid rgba(129,140,248,0.15);border-radius:12px;padding:12px 14px;font-size:12px;color:var(--text-secondary);">
            💡 Tip: Use the <b>Quick log</b> in the Food panel to log naturally — "2 samosas, 1 cup chai". This form is for simple single items.
          </div>
          <div><label class="field-label">Quantity</label><input name="qty" class="field" placeholder="100g, 2 pcs, 1 cup…"/></div>`;
      } else if (mode === "supplements") {
        extra.innerHTML = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;"><div><label class="field-label">Dose</label><input name="dose" class="field" placeholder="1 capsule"/></div><div><label class="field-label">Timing</label><select name="timing" class="field" style="appearance:none;color-scheme:dark;"><option>Morning</option><option>Afternoon</option><option>Evening</option><option>Night</option></select></div></div>` + daysPickerHTML(prefillDays);
      } else if (mode === "skin" || mode === "hair") {
        extra.innerHTML = `
          <div><label class="field-label">Category</label>
            <div style="display:flex;gap:6px;">
              ${[["skin","Skin"],["hair","Hair"]].map(([v,l]) => `<label style="flex:1;text-align:center;padding:10px;border:1px solid var(--line-hairline);border-radius:var(--r-sm);cursor:pointer;font-size:13px;font-weight:500;"><input type="radio" name="category" value="${v}" ${v===mode?"checked":""} style="display:none;"/><span>${l}</span></label>`).join("")}
            </div>
          </div>
          <div><label class="field-label">Dose / Usage</label><input name="dose" class="field" placeholder="${mode === "skin" ? "Pump twice, pea-sized…" : "Shampoo, conditioner…"}"/></div>
          <div><label class="field-label">When</label>
            <div style="display:flex;gap:6px;">
              ${["Morning","Evening","Both"].map((v,i) => `<label style="flex:1;text-align:center;padding:10px;border:1px solid var(--line-hairline);border-radius:var(--r-sm);cursor:pointer;font-size:13px;font-weight:500;"><input type="radio" name="ampm" value="${v}" ${i===0?"checked":""} style="display:none;"/><span>${v}</span></label>`).join("")}
            </div>
          </div>
          ${daysPickerHTML(prefillDays)}`;
        setTimeout(() => {
          // Highlight the selected pill style for both ampm AND category radios
          ['ampm', 'category'].forEach(group => {
            const radios = extra.querySelectorAll(`input[name="${group}"]`);
            const apply = () => radios.forEach(rr => {
              const lbl = rr.closest("label"); if (!lbl) return;
              if (rr.checked) { lbl.style.background = "var(--text-primary)"; lbl.style.color = "var(--bg-canvas)"; lbl.style.borderColor = "transparent"; }
              else            { lbl.style.background = "transparent";       lbl.style.color = "var(--text-secondary)"; lbl.style.borderColor = "var(--line-hairline)"; }
            });
            radios.forEach(r => r.addEventListener("change", apply));
            apply();
          });
        }, 50);
      } else if (mode === "junk") {
        extra.innerHTML = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;"><div><label class="field-label">Calories</label><input name="kcal" type="number" class="field" placeholder="0"/></div><div><label class="field-label">Time</label><input name="time" class="field" placeholder="3pm…"/></div></div><div><label class="field-label">Recovery plan</label><input name="recovery" class="field" placeholder="Fast tomorrow…"/></div>`;
      } else { extra.innerHTML = ""; }

      // Wire the day picker for any mode that rendered one (workout / skin / hair).
      setTimeout(wireDaysPicker, 50);

      pillarModal.removeAttribute("aria-hidden");
      pillarModal.removeAttribute("inert");
      pillarModal.dataset.open = "true";
      setTimeout(() => pillarForm.elements.name?.focus({ preventScroll: true }), 60);
    }

    const closePillar = () => {
      if (pillarModal.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      pillarModal.setAttribute("inert", "");
      pillarModal.dataset.open = "false";
      pillarForm.reset();
      document.getElementById("pillarEditId").value = "";
      document.getElementById("pillarEditKind").value = "";
      document.getElementById("pillarSubmitBtn").textContent = "Add";
    };

    habitModal.addEventListener("click",  e => { if (e.target === habitModal)  closeHabit(); });
    pillarModal.addEventListener("click", e => { if (e.target === pillarModal) closePillar(); });

    // ── EVENT DELEGATION ──────────────────────────────────────────────
    const _page = document.querySelector(".aurora-page");
    if (_page?._habitsCleanup) _page._habitsCleanup();

    async function _clickHandler(e) {
      const action    = e.target.closest("[data-action]")?.getAttribute("data-action");
      const pillarAdd = e.target.closest("[data-pillar-add]")?.getAttribute("data-pillar-add");
      const pillarTab = e.target.closest("[data-pillar]")?.getAttribute("data-pillar");

      if (action === "habit-add")        { e.preventDefault(); openHabit();   return; }
      if (action === "habit-add-close")  { e.preventDefault(); closeHabit();  return; }
      if (action === "pillar-add-close") { e.preventDefault(); closePillar(); return; }
      if (pillarAdd) { e.preventDefault(); openPillar(pillarAdd); return; }
      if (pillarTab && !action) { e.preventDefault(); renderPillar(pillarTab); return; }

      if (action === "body-clear") {
        e.preventDefault();
        if (!confirm("Clear all body stats?")) return;
        saveBodyStats({});
        renderPillar("body");
        showUndoToast("Stats cleared");
        return;
      }

      // Body panel buttons
      if (e.target.id === "bodyFullSetupBtn") {
        openOnboarding(() => { loadAll(); renderPillar("body"); }); return;
      }
      if (e.target.id === "bodyAddConditions" || e.target.id === "bodyEditConditions") {
        openOnboarding(() => { loadAll(); renderPillar("body"); }, { conditionsOnly: true }); return;
      }

      if (action === "habit-toggle") {
        e.preventDefault();
        const id = e.target.closest("[data-habit-id]")?.getAttribute("data-habit-id");
        if (!id) return;
        const idx = habits.findIndex(h => String(h.id) === String(id));
        if (idx < 0) return;
        const h = habits[idx];
        const serverDay  = todayServerIndex();
        const hist = (h.weeklyHistory || "0000000").padEnd(7,"0").split("");
        const willBeDone = hist[serverDay] !== "1";
        hist[serverDay] = willBeDone ? "1" : "0";
        h.weeklyHistory = hist.join("");
        h.completedToday = willBeDone;
        h.currentStreak = willBeDone ? (Number(h.currentStreak)||0)+1 : Math.max(0,(Number(h.currentStreak)||0)-1);
        // Haptic feedback — mirrors Apple Watch ring close sensation
        if (willBeDone) {
          window.lifeosHaptic?.("success"); // double-tap: "done ✓"
        } else {
          window.lifeosHaptic?.("light");   // single: "unmarked"
        }
        renderAll();
        try {
          const updated = await api(`/habits/${id}/toggleDay?dayIndex=${serverDay}&isDone=${willBeDone}`, "PUT");
          if (updated?.weeklyHistory) { Object.assign(habits[idx], updated); renderAll(); }
          await refreshStreaks();
          // A milestone moment when a streak first crosses a tier (7/30/100/365).
          if (willBeDone) celebrateStreak(maxStreak(habits));
        } catch {}
        return;
      }

      if (action === "plan-toggle") {
        e.preventDefault();
        const kind = e.target.closest("[data-kind]")?.getAttribute("data-kind");
        const id   = e.target.closest("[data-id]")?.getAttribute("data-id");
        if (!kind || !id) return;

        const coll = kind === "workouts" ? workouts
                   : kind === "supplements" ? supplements
                   : allProducts;
        const item = coll.find(x => String(x.id) === String(id));
        if (!item) return;

        // Optimistic local toggle so the checkbox responds instantly.
        const wasDone = kind === "workouts"
          ? isDoneToday(item.done, item.date)
          : isDoneToday(item.done, item.doneDate);
        item.done = !wasDone;
        const stamp = item.done ? new Date().toISOString() : null;
        if (kind === "workouts") item.date = stamp; else item.doneDate = stamp;
        window.lifeosHaptic?.(item.done ? "success" : "light");
        renderAll();

        try {
          const updated = await api(`/${kind}/${id}/toggle`, "PUT");
          if (updated && typeof updated === "object") { Object.assign(item, updated); renderAll(); }
        } catch {}
        return;
      }

      if (action === "habit-delete") {
        e.preventDefault(); e.stopPropagation();
        const id = e.target.closest("[data-habit-id]")?.getAttribute("data-habit-id");
        if (!id || !confirm("Delete this habit?")) return;
        habits = habits.filter(h => String(h.id) !== String(id));
        renderAll();
        try { await deleteHabit(id); } catch { await api(`/habits/${id}`, "DELETE"); }
        showUndoToast("Habit removed");
        return;
      }

      if (action === "habit-regen") {
        e.preventDefault(); e.stopPropagation();
        const id = e.target.closest("[data-habit-id]")?.getAttribute("data-habit-id");
        if (!id) return;
        const h = habits.find(x => String(x.id) === String(id));
        if (!confirm(`Mark yesterday as done for "${h?.name || "this habit"}"?\n\nNever miss twice — you get 3 repairs a month.`)) return;
        const updated = await api(`/habits/${id}/regenerate`, "PUT");
        if (updated && updated.id) {
          const idx = habits.findIndex(x => String(x.id) === String(id));
          if (idx >= 0) habits[idx] = updated;
          window.lifeosHaptic?.("success");
          renderAll();
          showUndoToast(`Yesterday repaired ✓ · streak ${updated.currentStreak || 0}d`);
        } else {
          showUndoToast(updated?.error || "Repair failed — limit may be reached");
        }
        return;
      }

      if (action === "pillar-edit") {
        e.preventDefault();
        const kind = e.target.closest("[data-kind]")?.getAttribute("data-kind");
        const id   = e.target.closest("[data-id]")?.getAttribute("data-id");
        const raw  = e.target.closest("[data-json]")?.getAttribute("data-json");
        if (!kind || !id || !raw) return;
        let data = {};
        try { data = JSON.parse(raw); } catch {}
        const modeMap = { workouts:"workout", foods:"food", supplements:"supplements", products:data.category||"skin", junk:"junk" };
        document.getElementById("pillarEditId").value   = id;
        document.getElementById("pillarEditKind").value = kind;
        document.getElementById("pillarSubmitBtn").textContent = "Save changes";
        openPillar(modeMap[kind] || kind, data.days);
        setTimeout(() => {
          const form = document.getElementById("pillarForm");
          if (form.elements.name)     form.elements.name.value     = data.name     || "";
          if (form.elements.sets)     form.elements.sets.value     = data.sets     || "";
          if (form.elements.reps)     form.elements.reps.value     = data.reps     || "";
          if (form.elements.qty)      form.elements.qty.value      = data.qty      || "";
          if (form.elements.dose)     form.elements.dose.value     = data.dose     || "";
          if (form.elements.timing)   form.elements.timing.value   = data.timing   || "Morning";
          if (form.elements.kcal)     form.elements.kcal.value     = data.kcal     || "";
          if (form.elements.time)     form.elements.time.value     = data.time     || "";
          if (form.elements.recovery) form.elements.recovery.value = data.recovery || "";

          // Skin/Hair products: pre-fill radio groups (ampm, category) + days picker
          if (kind === "products") {
            const setRadio = (name, value) => {
              const radios = form.querySelectorAll(`input[name="${name}"]`);
              radios.forEach(r => { r.checked = r.value === value; });
              radios.forEach(r => r.dispatchEvent(new Event("change")));
            };
            if (data.ampm)     setRadio("ampm", data.ampm);
            if (data.category) setRadio("category", data.category);
            // Days picker is already prefilled via openPillar(mode, data.days).
          }
        }, 80);
        return;
      }

      if (action === "pillar-delete") {
        e.preventDefault();
        const kind = e.target.closest("[data-kind]")?.getAttribute("data-kind");
        const id   = e.target.closest("[data-id]")?.getAttribute("data-id");
        if (!kind || !id || !confirm("Remove this entry?")) return;
        await api(`/${kind}/${id}`, "DELETE");
        if (kind === "workouts")    workouts    = workouts.filter(x => x.id != id);
        if (kind === "foods")       foods       = foods.filter(x => x.id != id);
        if (kind === "supplements") supplements = supplements.filter(x => x.id != id);
        if (kind === "products")    allProducts = allProducts.filter(x => x.id != id);
        if (kind === "junk")        junkItems   = junkItems.filter(x => x.id != id);
        renderPillar(activePillar); renderAll();
        showUndoToast("Removed");
        return;
      }
    }

    async function _submitHandler(e) {
      if (e.target.id === "bodyForm") {
        e.preventDefault();
        const fd = new FormData(e.target);
        const existing = getBodyStats();
        const stats = {
          ...existing,
          height:   Number(fd.get("height") || 0),
          weight:   Number(fd.get("weight") || 0),
          age:      Number(fd.get("age")    || 0),
          sex:      String(fd.get("sex")    || "male"),
          activity: String(fd.get("activity") || "moderate"),
          goal:     String(fd.get("goal")   || "maintain"),
        };
        saveBodyStats(stats);
        renderPillar("body");
        renderAll();
        showUndoToast("Stats saved ✓");
        return;
      }
    }

    _page?.addEventListener("click",  _clickHandler);
    _page?.addEventListener("submit", _submitHandler);
    if (_page) _page._habitsCleanup = () => {
      _page.removeEventListener("click",  _clickHandler);
      _page.removeEventListener("submit", _submitHandler);
    };

    habitForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(habitForm);
      const name = String(fd.get("name") || "").trim();
      if (!name) return;
      const type = String(fd.get("habitType") || "habit");

      // Routed as a workout → log to the Workout pillar instead of creating a habit.
      if (type === "workout") {
        closeHabit();
        try {
          const saved = await api("/workouts", "POST", { name, sets: 0, reps: 0, date: new Date().toISOString() });
          if (saved) workouts.unshift(saved);
        } catch {}
        workouts = (await api("/workouts")) || workouts;
        renderPillar("workout");
        renderAll();
        showUndoToast("Logged as workout 💪");
        return;
      }

      const targetPerWeek = parseInt(fd.get("habitDays") || "7", 10) || 7;
      closeHabit();
      try { await addHabit(name, targetPerWeek, "🎯"); } catch { await api("/habits", "POST", { name, targetPerWeek, emoji: "🎯" }); }
      habits = (await api("/habits")) || [];
      renderAll();
      showUndoToast("Habit added");
    });

    pillarForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(pillarForm);
      const name    = String(fd.get("name")    || "").trim();
      const editId   = String(fd.get("editId")   || "").trim();
      const editKind = String(fd.get("editKind") || "").trim();
      if (!name) return;
      const isEdit = !!editId;
      let endpoint = "", payload = { name };

      if (pillarMode === "workout") {
        endpoint = isEdit ? `/workouts/${editId}` : "/workouts";
        // Workout.days is a List<String> in the backend → send an array of day codes.
        const wdays = parseDays(fd.get("days")).map(i => FULL_DAYS[i]);
        payload  = { name, sets: Number(fd.get("sets")||0), reps: Number(fd.get("reps")||0), days: wdays, date: new Date().toISOString() };
      } else if (pillarMode === "food") {
        endpoint = isEdit ? `/foods/${editId}` : "/foods";
        payload  = { name, qty: String(fd.get("qty")||"100g"), date: new Date().toISOString() };
      } else if (pillarMode === "supplements") {
        endpoint = isEdit ? `/supplements/${editId}` : "/supplements";
        // Supplement.days is a String column → store comma-joined day codes ("Mon,Wed").
        const sdays = parseDays(fd.get("days")).map(i => FULL_DAYS[i]).join(",");
        payload  = { name, dose: String(fd.get("dose")||""), timing: String(fd.get("timing")||"Morning"), days: sdays };
      } else if (pillarMode === "skin" || pillarMode === "hair") {
        endpoint = isEdit ? `/products/${editId}` : "/products";
        const category = String(fd.get("category") || pillarMode);
        // Care.days is a String column → store comma-joined day codes ("Mon,Wed").
        const cdays = parseDays(fd.get("days")).map(i => FULL_DAYS[i]).join(",");
        payload  = { name, dose: String(fd.get("dose")||""), ampm: String(fd.get("ampm")||"Morning"), days: cdays, category };
      } else if (pillarMode === "junk") {
        endpoint = isEdit ? `/junk/${editId}` : "/junk";
        payload  = { name, kcal: Number(fd.get("kcal")||0), time: String(fd.get("time")||""), recovery: String(fd.get("recovery")||""), date: new Date().toISOString() };
      }

      const saved = await api(endpoint, isEdit ? "PUT" : "POST", payload);
      closePillar();
      document.getElementById("pillarEditId").value = "";
      document.getElementById("pillarEditKind").value = "";
      document.getElementById("pillarSubmitBtn").textContent = "Add";

      if (saved) {
        if (isEdit) {
          if (editKind==="workouts")    workouts    = workouts.map(x=>x.id==editId?saved:x);
          if (editKind==="foods")       foods       = foods.map(x=>x.id==editId?saved:x);
          if (editKind==="supplements") supplements = supplements.map(x=>x.id==editId?saved:x);
          if (editKind==="products")    allProducts = allProducts.map(x=>x.id==editId?saved:x);
          if (editKind==="junk")        junkItems   = junkItems.map(x=>x.id==editId?saved:x);
          showUndoToast("Updated");
        } else {
          if (pillarMode==="workout")                       workouts.unshift(saved);
          if (pillarMode==="food")                          foods.unshift(saved);
          if (pillarMode==="supplements")                   supplements.unshift(saved);
          if (pillarMode==="skin"||pillarMode==="hair")     allProducts.unshift(saved);
          if (pillarMode==="junk")                          junkItems.unshift(saved);
          showUndoToast("Added");
        }
        renderPillar(activePillar); renderAll();
      }
    });

    if (consumeIntent()?.type === "addHabit") openHabit();
    loadAll();
  },
};

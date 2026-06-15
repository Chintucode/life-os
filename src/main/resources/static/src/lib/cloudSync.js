// cloudSync.js — keeps the "life record" (aura history, lines, reflections,
// body stats) alive beyond this browser. These domains read/write
// localStorage synchronously everywhere, so localStorage stays the working
// copy; this module mirrors it to MySQL (/api/blobs):
//
//   · on boot: pull server blobs and MERGE into local (per-date union, local
//     wins on conflicts — the device you acted on last is the truth)
//   · on write: libs call markDirty(key); pushes are debounced upstream
//
// Losing years of "days you showed up" to a cleared browser is the one
// failure a Life OS can't have.
import { getToken } from "./auth.js";

const SYNC_KEYS = [
  "lifeos_aura_history",   // { "YYYY-MM-DD": {dis,min,int,avg} }
  "lifeos_lines",          // { definitions:[...], log:{date:{id:status}} }
  "lifeos_reflections",    // { "YYYY-MM-DD": {morning,evening,...} }
  "lifeos_body_stats",     // { weight,height,age,... }
];

async function api(endpoint, method = "GET", body = null) {
  let token = getToken();
  if (!token) return null;
  try { const p = JSON.parse(token); if (p.token) token = p.token; } catch {}
  token = token.replace(/^"|"$/g, "").replace(/^Bearer\s+/i, "");
  const opts = { method, headers: { Authorization: `Bearer ${token}` } };
  if (body) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
  try {
    const res = await fetch("/api" + endpoint, opts);
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

// ── Merge helpers ───────────────────────────────────────────────────
function parse(s) { try { return JSON.parse(s); } catch { return null; } }

// Local wins per entry — the device the user last acted on holds the truth.
function mergeValue(key, localStr, serverStr) {
  const local = parse(localStr), server = parse(serverStr);
  if (local == null) return serverStr;
  if (server == null) return localStr;

  if (key === "lifeos_lines") {
    const defs = [...(server.definitions || [])];
    (local.definitions || []).forEach(ld => {
      const i = defs.findIndex(d => d.id === ld.id);
      if (i >= 0) defs[i] = ld; else defs.push(ld);
    });
    const log = { ...(server.log || {}) };
    Object.entries(local.log || {}).forEach(([date, day]) => {
      log[date] = { ...(log[date] || {}), ...day };
    });
    return JSON.stringify({ definitions: defs, log });
  }

  if (typeof local === "object" && !Array.isArray(local) &&
      typeof server === "object" && !Array.isArray(server)) {
    return JSON.stringify({ ...server, ...local });
  }
  return localStr; // unknown shape — most recent activity wins
}

// ── Push (debounced per key) ────────────────────────────────────────
const _dirty = new Set();
let _pushTimer = null;

export function markDirty(key) {
  if (!SYNC_KEYS.includes(key)) return;
  _dirty.add(key);
  clearTimeout(_pushTimer);
  _pushTimer = setTimeout(flush, 1500);
}

export async function flush() {
  clearTimeout(_pushTimer);
  const keys = [..._dirty];
  _dirty.clear();
  for (const key of keys) {
    const value = localStorage.getItem(key);
    if (value != null) {
      const ok = await api(`/blobs/${key}`, "PUT", { value });
      if (!ok) _dirty.add(key); // retry on next markDirty/flush
    }
  }
}

// ── Hydrate on boot ─────────────────────────────────────────────────
let _hydrated = false;

export async function hydrate() {
  if (_hydrated) return false;
  const server = await api("/blobs");
  if (!server) return false;
  _hydrated = true;

  let changedLocal = false;
  for (const key of SYNC_KEYS) {
    const localStr  = localStorage.getItem(key);
    const serverStr = server[key] ?? null;
    if (localStr == null && serverStr == null) continue;

    const merged = mergeValue(key, localStr, serverStr);
    if (merged !== localStr && merged != null) {
      localStorage.setItem(key, merged);
      changedLocal = true;
    }
    if (merged !== serverStr && merged != null) {
      api(`/blobs/${key}`, "PUT", { value: merged }); // fire and forget
    }
  }
  return changedLocal;
}

const PREFIX = "lifeos.";
const mem = new Map();

function k(key) {
  return PREFIX + key;
}

function safeGet(key) {
  try {
    return localStorage.getItem(k(key));
  } catch {
    return mem.get(k(key)) ?? null;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(k(key), value);
  } catch {
    mem.set(k(key), value);
  }
}

function safeRemove(key) {
  try {
    localStorage.removeItem(k(key));
  } catch {
    mem.delete(k(key));
  }
}

export function readJson(key, fallback) {
  try {
    const raw = safeGet(key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJson(key, value) {
  try {
    safeSet(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export function remove(key) {
  safeRemove(key);
}

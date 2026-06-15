// push.js — Web Push subscription management (VAPID).
// Real phone notifications even when the tab is closed: morning intention,
// evening reflection, and the "N habits still open" nudge.
import { getToken } from "./auth.js";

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
    try { return await res.json(); } catch { return { ok: true }; }
  } catch { return null; }
}

function urlBase64ToUint8Array(base64) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

export function pushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** Ask permission, subscribe this browser, register with the backend. */
export async function enablePush() {
  if (!pushSupported()) return { ok: false, reason: "unsupported" };

  const perm = await Notification.requestPermission();
  if (perm !== "granted") return { ok: false, reason: perm };

  const reg = await navigator.serviceWorker.ready;
  const keyRes = await api("/push/key");
  if (!keyRes?.key) return { ok: false, reason: "no-key" };

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(keyRes.key),
    });
  }

  const json = sub.toJSON();
  const saved = await api("/push/subscribe", "POST", {
    endpoint: json.endpoint,
    keys: json.keys,
  });
  return saved ? { ok: true } : { ok: false, reason: "server" };
}

export async function disablePush() {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    await api("/push/subscribe", "DELETE", { endpoint: sub.endpoint });
    try { await sub.unsubscribe(); } catch {}
  }
}

export async function getPushPrefs() {
  return await api("/push/prefs");
}

/** prefs: { enabled, morningTime "07:00", eveningTime "21:00", habitTime|null } */
export async function savePushPrefs(prefs) {
  return await api("/push/prefs", "PUT", prefs);
}

export async function sendTestPush() {
  return await api("/push/test", "POST", {});
}

/**
 * API client — thin fetch wrapper over the existing Spring Boot REST API.
 * Mirrors the web's api() helper (dashboard.js/treasury.js) exactly:
 * Bearer JWT, /api prefix, DELETE/PUT return {ok}, 401/403 clears the session.
 */
import * as SecureStore from "expo-secure-store";

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || "http://localhost:8080").replace(/\/$/, "");
const TOKEN_KEY = "lifeos_token";

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) { onUnauthorized = fn; }

export async function getToken() { return SecureStore.getItemAsync(TOKEN_KEY); }
export async function setToken(t: string) { return SecureStore.setItemAsync(TOKEN_KEY, t); }
export async function clearToken() { return SecureStore.deleteItemAsync(TOKEN_KEY); }

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export async function api<T = any>(endpoint: string, method = "GET", body?: unknown): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`${API_URL}/api${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 || res.status === 403) {
    await clearToken();
    onUnauthorized?.();
    throw new ApiError(res.status, "Session expired — please log in again.");
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new ApiError(res.status, text || `Request failed (${res.status})`);
  }
  if (method === "DELETE" || method === "PUT") {
    // Same contract the web client uses — these endpoints may return no body.
    return { ok: true } as T;
  }
  return res.json() as Promise<T>;
}

// ── Auth endpoints (no token required) ─────────────────────────────────
export async function loginRequest(username: string, password: string) {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new ApiError(res.status, await res.text().catch(() => "Invalid username or password"));
  return res.json() as Promise<{ token: string; message: string }>;
}

export async function registerRequest(username: string, password: string, email?: string) {
  const res = await fetch(`${API_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, email }),
  });
  if (!res.ok) throw new ApiError(res.status, await res.text().catch(() => "Registration failed"));
  return res.text();
}

export async function firebaseLoginRequest(idToken: string) {
  const res = await fetch(`${API_URL}/api/auth/firebase-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) throw new ApiError(res.status, await res.text().catch(() => "Google sign-in failed"));
  return res.json() as Promise<{ token: string; username: string }>;
}

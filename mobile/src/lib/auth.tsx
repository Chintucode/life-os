/**
 * Auth context — JWT in SecureStore, username/password + optional Google.
 */
import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import AsyncStorageLike from "./prefs";
import {
  getToken, setToken, clearToken, setUnauthorizedHandler,
  loginRequest, registerRequest, firebaseLoginRequest,
} from "@/api/client";

interface AuthState {
  ready: boolean;
  authed: boolean;
  username: string | null;
  login: (u: string, p: string) => Promise<void>;
  register: (u: string, p: string, email?: string) => Promise<void>;
  loginWithFirebaseIdToken: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [username, setUsername] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const t = await getToken();
      setAuthed(!!t);
      setUsername(await AsyncStorageLike.get("lifeos_user_name"));
      setReady(true);
    })();
    setUnauthorizedHandler(() => setAuthed(false));
  }, []);

  const login = useCallback(async (u: string, p: string) => {
    const { token } = await loginRequest(u, p);
    await setToken(token);
    await AsyncStorageLike.set("lifeos_user_name", u);
    setUsername(u);
    setAuthed(true);
  }, []);

  const register = useCallback(async (u: string, p: string, email?: string) => {
    await registerRequest(u, p, email);
    await login(u, p);
  }, [login]);

  const loginWithFirebaseIdToken = useCallback(async (idToken: string) => {
    const { token, username: uname } = await firebaseLoginRequest(idToken);
    await setToken(token);
    await AsyncStorageLike.set("lifeos_user_name", uname);
    setUsername(uname);
    setAuthed(true);
  }, []);

  const logout = useCallback(async () => {
    await clearToken();
    setAuthed(false);
  }, []);

  return (
    <Ctx.Provider value={{ ready, authed, username, login, register, loginWithFirebaseIdToken, logout }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}

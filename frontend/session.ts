"use client";
import { useEffect, useState } from "react";
import { api, type Goal, type User } from "@/frontend/api";

/**
 * Real session state from GET /api/me (httpOnly cookie). Nothing about
 * sign-in is stored in the browser; this only caches the last answer
 * for the life of the page so screens do not flicker.
 */
export interface MeState { user: User; goals: Goal[] }
let cache: MeState | null | undefined; // undefined = not asked yet
let inflight: Promise<MeState | null> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export async function loadMe(force = false): Promise<MeState | null> {
  if (!force && cache !== undefined) return cache;
  if (!inflight) {
    inflight = api.me()
      .then((r) => ({ user: r.user, goals: r.goals }))
      .catch(() => null)
      .then((r) => { cache = r; inflight = null; emit(); return r; });
  }
  return inflight;
}
export function setMe(me: MeState | null) { cache = me; emit(); }

function useMeState(): MeState | null | undefined {
  const [me, set] = useState<MeState | null | undefined>(cache);
  useEffect(() => {
    const fn = () => set(cache);
    listeners.add(fn);
    if (cache === undefined) void loadMe();
    else set(cache);
    return () => { listeners.delete(fn); };
  }, []);
  return me;
}
/** null while loading, then whether the visitor is signed in. */
export function useSigned(): boolean | null {
  const me = useMeState();
  return me === undefined ? null : me !== null;
}
export function useMe(): MeState | null | undefined {
  return useMeState();
}

export async function demoSignIn(name?: string) {
  const r = await api.demoSignIn(name);
  await loadMe(true);
  return r;
}
export async function signOut() {
  try { await api.logout(); } catch {}
  setMe(null);
}

/** Remember where to send the visitor after sign-in (path only). */
export const returnTo = (path: string) => { try { sessionStorage.setItem("kanji-next", path); } catch {} };
export const takeReturnTo = (): string | null => {
  try { const v = sessionStorage.getItem("kanji-next"); sessionStorage.removeItem("kanji-next"); return v; } catch { return null; }
};

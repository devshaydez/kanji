"use client";
import { useCallback, useEffect, useState } from "react";

/**
 * Harmless UI preferences only (onboarding picks, reminder preview
 * toggles). Money, session, goals, grading and uploads never live here;
 * those come from the API.
 */
export function useStored<T>(key: string, initial: T) {
  const [value, set] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { const s = localStorage.getItem(`kanji-pref:${key}`); if (s) set(JSON.parse(s)); } catch {}
    setReady(true);
  }, [key]);
  const save = useCallback((next: T) => {
    set(next);
    try { localStorage.setItem(`kanji-pref:${key}`, JSON.stringify(next)); } catch {}
  }, [key]);
  return [value, save, ready] as const;
}

"use client";
import { createKanjiClient, KanjiApiError, RIGHTS_CONFIRMATION_TEXT } from "@/client/index";

export const api = createKanjiClient({ baseUrl: "" });
export { KanjiApiError, RIGHTS_CONFIRMATION_TEXT };
export type * from "@/client/index";

/** Plain message safe to show, from the API error body when there is one. */
export function errText(e: unknown, fallback = "Something went wrong. Try that again."): string {
  if (e instanceof KanjiApiError) return e.message;
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}
export const errStatus = (e: unknown) => (e instanceof KanjiApiError ? e.status : 0);
export const errData = (e: unknown): Record<string, unknown> =>
  e instanceof KanjiApiError && e.data && typeof e.data === "object" ? (e.data as Record<string, unknown>) : {};

import { createHash, timingSafeEqual } from "crypto";
import { env } from "./config";

/** Constant-time compare through fixed-size digests. */
export function secretMatches(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export type CronAuthResult =
  | { ok: true }
  | { ok: false; status: 401 | 503; error: string };

/**
 * Fail closed: with no CRON_SECRET configured the route is unavailable,
 * never open. Accepts Vercel Cron's Authorization Bearer header and the
 * x-cron-secret header for manual calls.
 */
export function checkCronAuth(req: Request, configuredSecret = env("CRON_SECRET")): CronAuthResult {
  if (!configuredSecret) {
    return { ok: false, status: 503, error: "Cron is not configured. Set CRON_SECRET to enable it." };
  }
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const provided = req.headers.get("x-cron-secret") || bearer;
  if (!secretMatches(provided, configuredSecret)) {
    return { ok: false, status: 401, error: "Bad cron secret" };
  }
  return { ok: true };
}

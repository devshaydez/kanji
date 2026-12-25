import { createHash, timingSafeEqual } from "crypto";
import { env } from "./config";

/**
 * Reviewer gate for dispute resolution. Fails closed: without
 * REVIEWER_SECRET set, nobody can resolve through the API. The secret
 * is compared in constant time and never logged.
 */
export function checkReviewerAuth(req: Request): { ok: boolean; error: string; status: number } {
  const secret = env("REVIEWER_SECRET");
  if (!secret)
    return { ok: false, error: "Reviewer access is not configured on this deployment.", status: 503 };
  const given =
    req.headers.get("x-reviewer-secret") ||
    (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(secret).digest();
  if (!given || !timingSafeEqual(a, b))
    return { ok: false, error: "Reviewer access denied.", status: 401 };
  return { ok: true, error: "", status: 200 };
}

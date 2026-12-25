import { NextResponse } from "next/server";
import { RateLimiter } from "./rules";
export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
const limiters = new Map<string, RateLimiter>();
export function rateLimit(name: string, key: string, limit: number, windowMs: number) {
  const id = `${name}:${limit}:${windowMs}`;
  if (!limiters.has(id)) limiters.set(id, new RateLimiter(limit, windowMs));
  const r = limiters.get(id)!.check(`${name}:${key}`);
  return r.ok ? null : NextResponse.json({ error: "Too many requests. Wait a little and try again.", retryAfterSeconds: r.retryAfterSeconds }, { status: 429, headers: { "retry-after": String(r.retryAfterSeconds) } });
}
export const clientKey = (req: Request, fallback = "anon") => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || fallback;
export async function body(req: Request): Promise<Record<string, unknown>> { try { return (await req.json()) as Record<string, unknown>; } catch { return {}; } }

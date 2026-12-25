export function splitPledge(totalMicro: number, parts: number): number[] {
  if (!Number.isInteger(totalMicro) || totalMicro <= 0) throw new Error("pledge must be a positive whole number of micro units");
  if (!Number.isInteger(parts) || parts < 1 || parts > 52) throw new Error("milestones must be between 1 and 52");
  const base = Math.floor(totalMicro / parts);
  const shares = Array.from({ length: parts }, () => base);
  shares[parts - 1] += totalMicro - base * parts;
  return shares;
}
export interface MilestonePlan { index: number; startPage: number; endPage: number; deadline: string; shareMicro: number; status: string }
export function planGoal(opts: { totalPages: number; milestoneCount: number; pledgeMicro: number; startMs: number; durationMs: number }): MilestonePlan[] {
  const { totalPages, milestoneCount, pledgeMicro, startMs, durationMs } = opts;
  if (totalPages < 1) throw new Error("book has no pages");
  const count = Math.min(milestoneCount, totalPages);
  const shares = splitPledge(pledgeMicro, count);
  return Array.from({ length: count }, (_, i) => ({
    index: i,
    startPage: Math.floor((i * totalPages) / count) + 1,
    endPage: Math.floor(((i + 1) * totalPages) / count),
    deadline: new Date(startMs + Math.round(((i + 1) * durationMs) / count)).toISOString(),
    shareMicro: shares[i],
    status: "open",
  }));
}
export const WORDS_PER_PAGE = 450;
export const READING_WPM = 230;
export const estimateSeconds = (words: number) => (words / READING_WPM) * 60;
export const thresholdSeconds = (words: number) => estimateSeconds(words) * 0.4;
export interface PageEval { counted: boolean; reason: string; threshold: number }
export function evaluatePage(input: { activeSeconds: number; words: number; scrollEnd: boolean; flipsLast10s?: number; hidden?: boolean }): PageEval {
  const threshold = thresholdSeconds(input.words);
  if (input.hidden) return { counted: false, reason: "paused while the page was hidden", threshold };
  if ((input.flipsLast10s ?? 0) >= 3) return { counted: false, reason: "pages are turning too fast to count as reading", threshold };
  if (!input.scrollEnd) return { counted: false, reason: "scroll to the end of the page first", threshold };
  if (input.activeSeconds < threshold) return { counted: false, reason: `keep reading: ${Math.ceil(threshold - input.activeSeconds)} more seconds on this page`, threshold };
  return { counted: true, reason: "counted", threshold };
}
/** Seconds to add for one heartbeat. Caps gaps, ignores hidden or idle time. */
export function heartbeatDelta(prevMs: number, nowMs: number, opts: { hidden?: boolean; idleSeconds?: number }): number {
  if (opts.hidden) return 0;
  if ((opts.idleSeconds ?? 0) > 120) return 0;
  const gap = (nowMs - prevMs) / 1000;
  if (gap <= 0) return 0;
  return Math.min(gap, 15);
}
export class RateLimiter {
  private buckets = new Map<string, { count: number; resetAt: number }>();
  constructor(private limit: number, private windowMs: number) {}
  check(key: string, now = Date.now()): { ok: boolean; retryAfterSeconds: number } {
    const b = this.buckets.get(key);
    if (!b || now >= b.resetAt) { this.buckets.set(key, { count: 1, resetAt: now + this.windowMs }); return { ok: true, retryAfterSeconds: 0 }; }
    if (b.count >= this.limit) return { ok: false, retryAfterSeconds: Math.ceil((b.resetAt - now) / 1000) };
    b.count += 1;
    return { ok: true, retryAfterSeconds: 0 };
  }
}
export const fmtTestMoney = (micro: number) => `${(micro / 1_000_000).toFixed(2)} test dollars`;

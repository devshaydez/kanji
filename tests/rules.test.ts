import { describe, expect, it } from "vitest";
import { splitPledge, planGoal, evaluatePage, heartbeatDelta, thresholdSeconds, RateLimiter } from "../lib/rules";
describe("split math", () => {
  it("splits equally", () => { expect(splitPledge(10_000_000, 4)).toEqual([2_500_000, 2_500_000, 2_500_000, 2_500_000]); });
  it("puts remainder in the last share", () => { expect(splitPledge(10_000_000, 3)).toEqual([3_333_333, 3_333_333, 3_333_334]); });
  it("sums to the pledge", () => { expect(splitPledge(5_000_000, 6).reduce((a, b) => a + b, 0)).toBe(5_000_000); });
  it("rejects bad input", () => { expect(() => splitPledge(0, 3)).toThrow(); expect(() => splitPledge(100, 0)).toThrow(); });
});
describe("goal planning", () => {
  it("covers all pages with rising deadlines", () => {
    const plan = planGoal({ totalPages: 100, milestoneCount: 4, pledgeMicro: 10_000_000, startMs: 0, durationMs: 4000 });
    expect(plan[0].startPage).toBe(1); expect(plan[3].endPage).toBe(100);
    expect(plan.map((m) => m.deadline)).toEqual([...plan.map((m) => m.deadline)].sort());
  });
  it("caps milestones at page count", () => {
    expect(planGoal({ totalPages: 2, milestoneCount: 8, pledgeMicro: 100, startMs: 0, durationMs: 1000 })).toHaveLength(2);
  });
});
describe("page counting", () => {
  const words = 450;
  it("threshold is 40 percent of estimate at 230 wpm", () => { expect(thresholdSeconds(words)).toBeCloseTo((450 / 230) * 60 * 0.4, 5); });
  it("fling is rejected", () => { expect(evaluatePage({ activeSeconds: 5, words, scrollEnd: true }).counted).toBe(false); });
  it("counts at threshold with scroll to end", () => { expect(evaluatePage({ activeSeconds: thresholdSeconds(words), words, scrollEnd: true }).counted).toBe(true); });
  it("needs scroll to end", () => { expect(evaluatePage({ activeSeconds: 999, words, scrollEnd: false }).counted).toBe(false); });
  it("rapid flips are rejected", () => { expect(evaluatePage({ activeSeconds: 999, words, scrollEnd: true, flipsLast10s: 3 }).counted).toBe(false); });
  it("hidden page never counts", () => { expect(evaluatePage({ activeSeconds: 999, words, scrollEnd: true, hidden: true }).counted).toBe(false); });
  it("short page threshold is proportionally short", () => { expect(thresholdSeconds(50)).toBeCloseTo(5.217, 2); });
  it("long page threshold is 40 percent at 230 wpm", () => { expect(thresholdSeconds(900)).toBeCloseTo(93.91, 2); });
  it("heartbeat caps gaps at 15s", () => { expect(heartbeatDelta(0, 600_000, {})).toBe(15); });
  it("heartbeat ignores hidden and idle over 2 minutes", () => {
    expect(heartbeatDelta(0, 5000, { hidden: true })).toBe(0);
    expect(heartbeatDelta(0, 5000, { idleSeconds: 121 })).toBe(0);
    expect(heartbeatDelta(0, 5000, { idleSeconds: 30 })).toBe(5);
  });
});
describe("rate limiter", () => {
  it("allows up to the limit then blocks with retry time", () => {
    const rl = new RateLimiter(2, 60_000);
    expect(rl.check("a", 0).ok).toBe(true);
    expect(rl.check("a", 1000).ok).toBe(true);
    const blocked = rl.check("a", 2000);
    expect(blocked.ok).toBe(false); expect(blocked.retryAfterSeconds).toBe(58);
    expect(rl.check("b", 2000).ok).toBe(true);
    expect(rl.check("a", 61_000).ok).toBe(true);
  });
});

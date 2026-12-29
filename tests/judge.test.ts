import { describe, expect, it } from "vitest";
import { buildJudgeGoal } from "../lib/judge";
import { readingGate } from "../lib/reading-gate";
import { thresholdSeconds } from "../lib/rules";
describe("judge preview", () => {
  it("prepares a fresh one-page Camp 1 with half the test pledge at stake", () => {
    const g = buildJudgeGoal("u1", "ip", 1_700_000_000_000);
    expect(g.judgePreview).toBe(true); expect(g.demo).toBe(true);
    expect(g.milestones[0]).toMatchObject({ startPage: 1, endPage: 1, shareMicro: 2_500_000 });
    expect(g.milestones[1]).toMatchObject({ startPage: 2, endPage: 14 });
    expect(readingGate(g, g.milestones[0]).ok).toBe(false);
    g.pagesRead = [1]; expect(readingGate(g, g.milestones[0]).ok).toBe(true);
    // Page 1 is 450 words: normal timed threshold, no rule change.
    expect(thresholdSeconds(450)).toBeCloseTo(46.96, 1);
  });
});

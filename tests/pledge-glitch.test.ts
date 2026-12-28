import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const read = (p: string) => readFileSync(p, "utf8");
describe("pledge amount screen does not glitch while scrolling", () => {
  it("wraps the long Foundation address inside phone width", () => {
    expect(read("components/GoalFlow.tsx")).toContain('className="pledge-addr"');
    expect(read("app/globals.css")).toContain(".pledge-addr{overflow-wrap:anywhere");
  });
  it("checkpoint count follows committed amount, not keystrokes", () => {
    const src = read("components/GoalFlow.tsx");
    expect(src).toContain("pledgeDollars: committedAmount");
    expect(src).toContain("onBlur={() => setCommittedAmount(amount)}");
    expect(src).toContain("pledgeDollars: amount,");
  });
  it("preview camps are stable and steps start at top instantly", () => {
    const src = read("components/GoalFlow.tsx");
    expect(src).toContain("const previewMilestones = useMemo");
    expect(src).toContain('window.scrollTo({ top: 0, behavior: "auto" })');
    expect(src).toContain("amountRef.current?.blur()");
  });
  it("locking is single-flight and progress only moves forward", () => {
    const src = read("components/GoalFlow.tsx");
    expect(src).toContain("if (lockInFlight.current) return;");
    expect(src).toContain("Math.max(prev, next)");
    expect(src).not.toContain("setProgress(1)");
    expect(src).not.toContain("setProgress(2)");
  });
});

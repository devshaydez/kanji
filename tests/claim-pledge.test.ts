import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");

describe("claim floor, no ceiling", () => {
  it("each claim adds on top of the current balance", () => {
    const faucet = read("app/api/faucet/route.ts");
    expect(faucet).toContain("const CLAIM_MIST = 10_500_000_000n");
    expect(faucet).toContain("const target = startBalance + CLAIM_MIST");
    expect(faucet).not.toContain("TARGET_MIST");
    expect(faucet).not.toContain("enough for a $5 pledge");
  });
  it("pledge amounts have no artificial cap", () => {
    for (const p of ["app/api/goals/route.ts", "app/api/expeditions/route.ts"]) {
      const src = read(p);
      expect(src).not.toContain("[5, 10, 20].includes");
      expect(src).toContain("pledgeDollars <= 0");
    }
    expect(read("components/GoalFlow.tsx")).toContain("Or your own amount");
  });
});

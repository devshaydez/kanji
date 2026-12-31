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
    // Pool stays abundant and the reader never waits on the faucet.
    expect(faucet).toContain("const POOL_ABUNDANT_MIST = 200_000_000_000n");
    expect(faucet).not.toContain("FAUCET_FALLBACK_MS");
    expect(faucet).toContain("refilling right now");
  });
  it("judge and demo claim does not report a refill error when the shared pool is funded", () => {
    const faucet = read("app/api/faucet/route.ts");
    // Demo readers share the pool account, so a self-transfer is
    // skipped; the funded branch must answer before the 503 refill
    // error, or Judge preview claim fails with a full balance.
    const shared = faucet.indexOf("demoShared: true");
    const refillError = faucet.indexOf("refilling right now");
    expect(shared).toBeGreaterThan(-1);
    expect(refillError).toBeGreaterThan(shared);
    expect(faucet).toContain("pool.toSuiAddress().toLowerCase() === address.toLowerCase()");
    expect(faucet).toContain("balance > POOL_RESERVE_MIST");
    expect(faucet).toContain("already in the shared demo account");
    expect(faucet).toContain("no transfer was needed");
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

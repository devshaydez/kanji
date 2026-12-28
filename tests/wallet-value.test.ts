import { describe, expect, it } from "vitest";
import { walletValuation } from "../lib/wallet-value";

describe("wallet valuation", () => {
  it("counts claimed test SUI at the live quote before any swap", () => {
    // Shay's claim: 10.50 test SUI, no DBUSDC yet, quote 0.55.
    const v = walletValuation("10500000000", "0", 0.55);
    expect(v.dbusdcReadyMicro).toBe(0);
    expect(v.suiValueMicro).toBe(5_775_000);
    expect(v.totalTestDollarsMicro).toBe(5_775_000);
    expect((v.totalTestDollarsMicro / 1_000_000).toFixed(2)).toBe("5.78");
  });

  it("adds DBUSDC ready and SUI to swap together", () => {
    const v = walletValuation("2000000000", "1500000", 0.55);
    expect(v.dbusdcReadyMicro).toBe(1_500_000);
    expect(v.suiValueMicro).toBe(1_100_000);
    expect(v.totalTestDollarsMicro).toBe(2_600_000);
  });

  it("invents no rate when the pool quote is missing", () => {
    const v = walletValuation("10500000000", "250000", null);
    expect(v.suiQuoteRate).toBeNull();
    expect(v.suiValueMicro).toBe(0);
    expect(v.totalTestDollarsMicro).toBe(250_000);
  });
});

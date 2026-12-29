import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseWithdraw, formatWithdrawAmount } from "../lib/withdraw";
import { buildWithdrawTx, allowedMoveCallTargets } from "../lib/chain";
const read = (p: string) => readFileSync(p, "utf8");
const to = "0x" + "a".repeat(64);
describe("withdraw free balance", () => {
  it("parses test SUI and DBUSDC amounts exactly", () => {
    expect(parseWithdraw({ coin: "sui", amount: "1.5", to }).amountRaw).toBe(1_500_000_000n);
    expect(parseWithdraw({ coin: "dbusdc", amount: "2.50", to }).amountRaw).toBe(2_500_000n);
    expect(formatWithdrawAmount("sui", 1_500_000_000n)).toBe("1.5 test SUI");
  });
  it("rejects bad address, zero, excess decimals", () => {
    expect(() => parseWithdraw({ coin: "sui", amount: "1", to: "0x123" })).toThrow("full Sui address");
    expect(() => parseWithdraw({ coin: "sui", amount: "0", to })).toThrow("above zero");
    expect(() => parseWithdraw({ coin: "dbusdc", amount: "0.0000001", to })).toThrow("decimal places");
  });
  it("builds transfer from reader coins and sponsor allowlist covers coin funds calls", async () => {
    const tx = buildWithdrawTx({ sender: "0x" + "b".repeat(64), to, coin: "dbusdc", amountRaw: 100n });
    expect(tx).toBeTruthy();
    expect(allowedMoveCallTargets()).toContain("0x2::coin::redeem_funds");
    expect(read("lib/chain.ts")).toContain("useGasCoin: false");
  });
  it("demo plain, signed-in sign, confirm verified, wallet UI present", () => {
    expect(read("app/api/wallet/withdraw/route.ts")).toContain("shared test account, so it cannot withdraw");
    expect(read("app/api/wallet/withdraw/confirm/route.ts")).toContain("does not show this withdraw");
    const page = read("app/wallet/page.tsx");
    expect(page).toContain("Withdraw test funds"); expect(page).toContain("sponsorSignExecute"); expect(page).toContain("See transaction");
  });
});
describe("page motion", () => {
  it("blur in enter, blur out exit, scroll reveal, reduced motion", () => {
    const m = read("components/PageMotion.tsx"); const css = read("app/globals.css");
    expect(m).toContain("pageenter"); expect(m).toContain("pageexit"); expect(m).toContain("IntersectionObserver");
    expect(css).toContain("@keyframes pageblur-in"); expect(css).toContain("prefers-reduced-motion:reduce");
  });
});

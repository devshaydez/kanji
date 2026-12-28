import { describe, expect, it } from "vitest";
import {
  allowedMoveCallTargets,
  buildCancelTx,
  buildDemoPledgeTx,
  buildExtendDeadlineTx,
  buildMintBadgeTx,
  buildRecordPassTx,
  buildSealApproveTx,
  buildSettleTx,
  sealServerConfigs,
} from "../lib/chain";
import {
  CHAIN_DEFAULTS,
  SUI_TYPE,
  charityIsPlaceholder,
  configStatus,
  dbusdcType,
  packageId,
  pledgeCoinType,
} from "../lib/config";

const sender = "0x73f2677da0db9e33b0cb78f0001be5bd992960559fccac5f520d119ebb2f162e";
const pledge = "0xb21e57ef00000000000000000000000000000000000000000000000000fa8832";

function moveCalls(tx: { getData: () => { commands: unknown[] } }) {
  return (tx.getData().commands as Record<string, unknown>[])
    .filter((c) => "MoveCall" in c)
    .map((c) => (c as unknown as { MoveCall: Record<string, unknown> }).MoveCall);
}

describe("public chain defaults", () => {
  it("bakes in the deployed package and coin type", () => {
    expect(packageId()).toBe(CHAIN_DEFAULTS.packageId);
    expect(dbusdcType()).toContain("::DBUSDC::DBUSDC");
    expect(pledgeCoinType()).toBe(dbusdcType());
  });
  it("health shows chain configured with the real Lofi Foundation charity", () => {
    const c = configStatus();
    expect(c.chain).toBe(true);
    expect(c.packageId).toBe(true);
    expect(c.configId).toBe(true);
    expect(c.seal).toBe(true);
    expect(charityIsPlaceholder()).toBe(false);
    expect(c.charityIsPlaceholder).toBe(false);
    expect(CHAIN_DEFAULTS.lofiFoundationAddress).toBe("0xb1a99b2135e594ed62506352a79362a146dda11398cacb187cb42533b66ce69c");
  });
  it("seal defaults to three testnet servers", () => {
    expect(sealServerConfigs()).toHaveLength(3);
  });
});

describe("pledge transaction builders", () => {
  it("settle takes config, pledge and clock with a coin type argument", () => {
    const [call] = moveCalls(buildSettleTx(sender, pledge));
    expect(call.module).toBe("pledge");
    expect(call.function).toBe("settle");
    expect(call.typeArguments).toEqual([dbusdcType()]);
    expect(call.arguments).toHaveLength(3);
  });
  it("cancel takes pledge and clock", () => {
    const [call] = moveCalls(buildCancelTx(sender, pledge));
    expect(call.function).toBe("cancel");
    expect(call.arguments).toHaveLength(2);
  });
  it("mint_badge takes only the pledge, no clock", () => {
    const [call] = moveCalls(buildMintBadgeTx(sender, pledge));
    expect(call.function).toBe("mint_badge");
    expect(call.arguments).toHaveLength(1);
  });
  it("record_pass takes cap, pledge, index, hash and clock, no blob", () => {
    const [call] = moveCalls(buildRecordPassTx(sender, pledge, 0, "ab".repeat(32)));
    expect(call.function).toBe("record_pass");
    expect(call.arguments).toHaveLength(5);
  });
  it("extend_deadline takes cap, pledge and new deadline", () => {
    const [call] = moveCalls(buildExtendDeadlineTx(sender, pledge, 123456));
    expect(call.function).toBe("extend_deadline");
    expect(call.arguments).toHaveLength(3);
  });
  it("seal approve takes id, config and pledge", () => {
    const [call] = moveCalls(buildSealApproveTx(sender, pledge));
    expect(call.function).toBe("seal_approve_transcript");
    expect(call.arguments).toHaveLength(3);
  });
  it("demo pledge is create_pledge in test SUI", () => {
    const calls = moveCalls(
      buildDemoPledgeTx({
        sender,
        bookId: "alice",
        milestoneCount: 2,
        finalDeadlineMs: 123456,
        amountMist: 3_000_000n,
      }),
    );
    const create = calls.find((c) => c.function === "create_pledge");
    expect(create).toBeTruthy();
    expect(create!.module).toBe("pledge");
    expect(create!.typeArguments).toEqual([SUI_TYPE]);
    expect(create!.arguments).toHaveLength(6);
  });
  it("sponsor allowlist uses the pledge module and the swap", () => {
    const targets = allowedMoveCallTargets();
    expect(targets).toContain(`${packageId()}::pledge::create_pledge`);
    expect(targets.some((t) => t.endsWith("::pool::swap_exact_base_for_quote"))).toBe(true);
    // DEEP pool fee is bought in the same PTB, and the reader's own
    // address balance resolves through framework coin calls.
    expect(targets.some((t) => t.endsWith("::pool::swap_exact_quote_for_base"))).toBe(true);
    for (const fn of ["redeem_funds", "send_funds", "zero"])
      expect(targets).toContain(`0x2::coin::${fn}`);
    expect(targets.some((t) => t.includes("::kanji::"))).toBe(false);
  });
});

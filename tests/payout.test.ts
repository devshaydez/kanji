import { describe, expect, it } from "vitest";
import { defaultSettings } from "../lib/settings";
import { attemptPayout, hasPendingPayout } from "../lib/payout";
import { checkCronAuth, secretMatches } from "../lib/cron-auth";
import { fetchAndReconcileGoal, reconcileGoalFromPledge, verifyTxForPledge } from "../lib/reconcile";
import { mountainState, pledgeDisclosure, reminderCopy, TAGLINE } from "../lib/lofi";
import { packageId, dbusdcType } from "../lib/config";
import type { Checkin, Goal, User } from "../lib/store";

const reader = "0x73f2677da0db9e33b0cb78f0001be5bd992960559fccac5f520d119ebb2f162e";
const pledgeId = "0x" + "ab".repeat(32);
function goal(partial: Partial<Goal> = {}): Goal {
  return {
    id: "g1", userId: "u1", bookId: "alice", bookTitle: "Alice", totalPages: 10,
    pledgeMicro: 10_000_000,
    milestones: [
      { index: 0, startPage: 1, endPage: 5, deadline: "2027-01-01T00:00:00.000Z", shareMicro: 5_000_000, status: "open" },
      { index: 1, startPage: 6, endPage: 10, deadline: "2027-01-02T00:00:00.000Z", shareMicro: 5_000_000, status: "open" },
    ],
    createdAt: new Date().toISOString(), goalEnd: "2027-01-02T00:00:00.000Z",
    finalDeadline: "2027-01-05T00:00:00.000Z", status: "active", demo: false,
    onChain: { onChain: true, pledgeId, coinType: dbusdcType(), amountRaw: "10000000", note: "verified" },
    returnedMicro: 0, charityMicro: 0, pagesRead: [1, 2, 3, 4, 5], skimmedPages: [],
    bookmarks: [], currentPage: 1, ...partial,
  };
}
function checkin(partial: Partial<Checkin> = {}): Checkin {
  return {
    id: "c1", userId: "u1", goalId: "g1", milestoneIndex: 0, mode: "ai", demo: false,
    questions: [{ q: "q", hint: "h" }], answers: ["a long enough answer"], hintsUsed: [],
    status: "open", scorePercent: 83, createdAt: new Date().toISOString(), ...partial,
  };
}
const user = (): User => ({
  id: "u1", name: "Reader", address: reader, demo: false, auth: "enoki",
  createdAt: new Date().toISOString(), streak: 0, badges: [],
  settings: defaultSettings(),
});

describe("pending payout state machine", () => {
  it("record_pass failure leaves pending, not passed or returned", async () => {
    const g = goal(); const c = checkin();
    const result = await attemptPayout(c, g, user(), async () => ({ onChain: "false", recordPass: "pending payout: RPC error" }));
    expect(result.state).toBe("pending-payout");
    expect(g.milestones[0].status).toBe("pending-payout");
    expect(c.status).toBe("pending-payout");
    expect(g.returnedMicro).toBe(0);
    expect(hasPendingPayout(g)).toBe(true);
    expect(mountainState(g).campsReached).toBe(0);
  });
  it("retry succeeds, then double retry is idempotent", async () => {
    const g = goal(); const c = checkin(); const u = user();
    await attemptPayout(c, g, u, async () => ({ onChain: "false", recordPass: "failed" }));
    let calls = 0;
    const succeed = async (ci: Checkin) => { calls++; ci.recordPassDigest = "Digest1111111111111111111111111111111111"; return { onChain: "true", recordPassDigest: ci.recordPassDigest, recordPassExplorer: "https://suiscan.xyz/testnet/tx/x" }; };
    const first = await attemptPayout(c, g, u, succeed);
    expect(first.state).toBe("passed");
    expect(g.milestones[0].status).toBe("passed");
    expect(g.milestones[0].payoutDigest).toBeTruthy();
    expect(g.returnedMicro).toBe(5_000_000);
    const second = await attemptPayout(c, g, u, succeed);
    expect(second.state).toBe("passed");
    expect(second.digest).toBe(first.digest);
    expect(g.returnedMicro).toBe(5_000_000);
    expect(calls).toBe(1);
  });
  it("practice pass on a real pledge marks nothing passed or pending", async () => {
    const g = goal(); const c = checkin({ mode: "practice" });
    const result = await attemptPayout(c, g, user(), async () => { throw new Error("must not run"); });
    expect(result.state).toBe("practice-only");
    expect(g.milestones[0].status).toBe("open");
    expect(c.status).toBe("practice-passed");
    expect(g.returnedMicro).toBe(0);
  });
  it("summit only after every milestone confirms", async () => {
    const g = goal(); const u = user();
    const succeed = async (ci: Checkin) => { ci.recordPassDigest = `Digest${ci.milestoneIndex}`; return { onChain: "true", recordPassDigest: ci.recordPassDigest }; };
    await attemptPayout(checkin(), g, u, succeed);
    expect(mountainState(g)).toMatchObject({ campsReached: 1, stage: "climbing", summitReached: false });
    await attemptPayout(checkin({ id: "c2", milestoneIndex: 1 }), g, u, succeed);
    expect(g.status).toBe("completed");
    expect(mountainState(g)).toMatchObject({ campsReached: 2, stage: "summit", summitReached: true });
    expect(u.badges).toContain("Summit badge");
  });
});

function pledgeObject(status: number, over: Record<string, unknown> = {}, objectId = pledgeId) {
  return { object: {
    objectId,
    type: `${packageId()}::pledge::Pledge<${dbusdcType()}>`,
    json: {
      reader, book_id: "alice", total_amount: "10000000",
      milestone_amounts: ["5000000", "5000000"], passed: [true, false],
      final_deadline_ms: "1799107200000", status, ...over,
    },
  } };
}
const expected = { pledgeId, coinType: dbusdcType(), reader, totalRaw: "10000000" };

describe("cancel/settle reconcile", () => {
  it("correct settled state updates once and is idempotent", () => {
    const g = goal();
    const first = reconcileGoalFromPledge(g, pledgeObject(1), expected, "SettleDigest111111111111111111111111111");
    expect(first).toMatchObject({ ok: true, changed: true, chainStatus: "settled", charityMicro: 5_000_000, returnedMicro: 5_000_000 });
    expect(g.status).toBe("settled");
    expect(g.milestones.map((m) => m.status)).toEqual(["passed", "to-charity"]);
    const second = reconcileGoalFromPledge(g, pledgeObject(1), expected);
    expect(second.changed).toBe(false);
    expect(g.charityMicro).toBe(5_000_000);
  });
  it("correct cancelled state marks full refund", () => {
    const g = goal();
    const r = reconcileGoalFromPledge(g, pledgeObject(2, { passed: [false, false] }), expected);
    expect(r).toMatchObject({ ok: true, chainStatus: "cancelled", returnedMicro: 10_000_000 });
    expect(g.status).toBe("cancelled");
  });
  it("wrong pledge, reader, amount or active state changes nothing", () => {
    const g = goal();
    expect(reconcileGoalFromPledge(g, pledgeObject(1, {}, "0x" + "cd".repeat(32)), expected).ok).toBe(false);
    expect(reconcileGoalFromPledge(g, pledgeObject(1, { reader: "0x" + "11".repeat(32) }), expected).ok).toBe(false);
    expect(reconcileGoalFromPledge(g, pledgeObject(1, { total_amount: "1" }), expected).ok).toBe(false);
    const active = reconcileGoalFromPledge(g, pledgeObject(0), expected);
    expect(active).toMatchObject({ ok: true, changed: false, chainStatus: "active" });
    expect(g.status).toBe("active");
  });
  it("wrong digest is rejected before reconcile", async () => {
    const g = goal();
    const digest = "WrongDigest111111111111111111111111111111";
    const r = await fetchAndReconcileGoal(g, expected, async () => pledgeObject(1), digest,
      async () => ({ Transaction: { digest, status: { success: true }, effects: { changedObjects: [{ objectId: "0x" + "11".repeat(32) }] } } }));
    expect(r.ok).toBe(false);
    expect(g.status).toBe("active");
    expect(verifyTxForPledge({ Transaction: { digest, status: { success: true }, effects: { changedObjects: [{ objectId: pledgeId }] } } }, pledgeId, digest).ok).toBe(true);
  });
});

describe("cron auth fails closed", () => {
  const req = (headers: Record<string, string> = {}) => new Request("https://example.test/api/cron/reminders", { headers });
  it("unset secret is 503, never open", () => {
    expect(checkCronAuth(req(), "")).toMatchObject({ ok: false, status: 503 });
    expect(checkCronAuth(req({ "x-cron-secret": "anything" }), "")).toMatchObject({ ok: false, status: 503 });
  });
  it("wrong secret is 401 and correct secret passes both header forms", () => {
    expect(checkCronAuth(req({ "x-cron-secret": "wrong" }), "right-secret")).toMatchObject({ ok: false, status: 401 });
    expect(checkCronAuth(req({ "x-cron-secret": "right-secret" }), "right-secret").ok).toBe(true);
    expect(checkCronAuth(req({ authorization: "Bearer right-secret" }), "right-secret").ok).toBe(true);
    expect(secretMatches("a", "a")).toBe(true);
    expect(secretMatches("a", "b")).toBe(false);
  });
});

describe("Lofi companion model", () => {
  it("tagline, disclosure and missed-day copy are exact and honest", () => {
    expect(TAGLINE).toBe("Bet on yourself. Rebuild your reading habit with the Yeti.");
    const d = pledgeDisclosure();
    expect(d.unfinishedSharesGoTo).toBe("Lofi Foundation");
    expect(d.charityIsPlaceholder).toBe(false);
    expect(d.charityAddress).toBe("0xb1a99b2135e594ed62506352a79362a146dda11398cacb187cb42533b66ce69c");
    expect(d.text).toContain("no real value reaches the foundation");
    expect(d.text).toContain("no LOFI token");
    expect(reminderCopy({ bookTitle: "Alice", overdue: true }).message).toContain("Lofi's waiting at camp");
  });
});

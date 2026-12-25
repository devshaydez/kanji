import { describe, expect, it, vi } from "vitest";
import { readingGate, missingMilestonePages } from "../lib/reading-gate";
import { verifyPledgeObject, fetchAndVerifyPledge, normalizeMoveType } from "../lib/pledge-verify";
import { demoCapError, demoBalanceOk, DEMO_CAPS } from "../lib/demo-caps";
import { countWords, pageWordCount } from "../lib/books-text";
import { bookById } from "../lib/books-data";
import { createPgStateStore, pgSslOptions } from "../lib/pg-store";
import { verifySignInSignature } from "../lib/auth-verify";
import { packageId, dbusdcType } from "../lib/config";
import { evaluatePage, thresholdSeconds } from "../lib/rules";
import type { Goal } from "../lib/store";

const reader = "0x73f2677da0db9e33b0cb78f0001be5bd992960559fccac5f520d119ebb2f162e";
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
    onChain: { note: "not on-chain" }, returnedMicro: 0, charityMicro: 0,
    pagesRead: [], skimmedPages: [], bookmarks: [], currentPage: 1,
    ...partial,
  };
}

describe("check-in reading gate", () => {
  it("blocks a check-in when no milestone page was counted", () => {
    const g = goal();
    const gate = readingGate(g, g.milestones[0]);
    expect(gate.ok).toBe(false);
    expect(gate.missingPages).toEqual([1, 2, 3, 4, 5]);
    expect(gate.message).toContain("not been counted as read");
  });
  it("names skimmed pages that need rereading", () => {
    const g = goal({ pagesRead: [1, 2, 3, 4], skimmedPages: [5] });
    const gate = readingGate(g, g.milestones[0]);
    expect(gate.ok).toBe(false);
    expect(gate.skimmedPages).toEqual([5]);
    expect(gate.message).toContain("skimmed");
  });
  it("opens only when every milestone page was counted", () => {
    const g = goal({ pagesRead: [1, 2, 3, 4, 5] });
    expect(readingGate(g, g.milestones[0]).ok).toBe(true);
    expect(missingMilestonePages(g, g.milestones[1])).toEqual([6, 7, 8, 9, 10]);
  });
});

describe("server-derived page words", () => {
  it("counts words from text, so a claimed one-word page changes nothing", () => {
    const page = Array.from({ length: 450 }, () => "word").join(" ");
    expect(countWords(page)).toBe(450);
    // The old bypass: words=1 made the threshold near zero. The server
    // now uses the real count, so 2 seconds still does not count.
    expect(thresholdSeconds(1)).toBeLessThan(1);
    expect(evaluatePage({ activeSeconds: 2, words: countWords(page), scrollEnd: true }).counted).toBe(false);
  });
  it("derives words from the actual book page and rejects missing pages", async () => {
    const book = bookById("yellow-wallpaper")!;
    const first = await pageWordCount(book, 1);
    expect(first).not.toBeNull();
    expect(first!.words).toBeGreaterThan(100);
    expect(await pageWordCount(book, 9999)).toBeNull();
    expect(await pageWordCount(book, 0)).toBeNull();
  }, 60_000);
});

const expected = {
  reader, bookId: "alice", totalRaw: 10_000_000n, milestoneCount: 2,
  finalDeadlineMs: Date.parse("2027-01-05T00:00:00.000Z"), coinType: dbusdcType(),
};
function pledgeObject(over: Record<string, unknown> = {}, type?: string) {
  return { object: {
    objectId: "0x" + "ab".repeat(32),
    type: type ?? `${packageId()}::pledge::Pledge<${dbusdcType()}>`,
    json: {
      reader, book_id: "alice", total_amount: "10000000",
      milestone_amounts: ["5000000", "5000000"], passed: [false, false],
      final_deadline_ms: String(expected.finalDeadlineMs), status: 0,
      ...over,
    },
  } };
}

describe("pledge attach verification (mocked chain reads)", () => {
  it("accepts a pledge that matches reader, book, amount, shares and deadline", () => {
    expect(verifyPledgeObject(pledgeObject(), expected).ok).toBe(true);
  });
  it("rejects a pledge belonging to another reader", () => {
    const r = verifyPledgeObject(pledgeObject({ reader: "0x" + "11".repeat(32) }), expected);
    expect(r.ok).toBe(false); expect(r.error).toContain("different reader");
  });
  it("rejects a wrong amount and wrong shares", () => {
    expect(verifyPledgeObject(pledgeObject({ total_amount: "9000000" }), expected).ok).toBe(false);
    expect(verifyPledgeObject(pledgeObject({ milestone_amounts: ["9000000", "1000000"] }), expected).ok).toBe(false);
  });
  it("rejects a wrong object type and wrong coin", () => {
    expect(verifyPledgeObject(pledgeObject({}, `${packageId()}::pledge::Badge`), expected).ok).toBe(false);
    expect(verifyPledgeObject(pledgeObject({}, `${packageId()}::pledge::Pledge<0x2::sui::SUI>`), expected).ok).toBe(false);
  });
  it("rejects wrong book, deadline, settled status and already-passed", () => {
    expect(verifyPledgeObject(pledgeObject({ book_id: "dracula" }), expected).ok).toBe(false);
    expect(verifyPledgeObject(pledgeObject({ final_deadline_ms: "1" }), expected).ok).toBe(false);
    expect(verifyPledgeObject(pledgeObject({ status: 1 }), expected).ok).toBe(false);
    expect(verifyPledgeObject(pledgeObject({ passed: [true, false] }), expected).ok).toBe(false);
  });
  it("rejects a nonexistent pledge", async () => {
    const r = await fetchAndVerifyPledge("0x" + "11".repeat(32), expected, async () => { throw new Error("not found"); });
    expect(r.ok).toBe(false); expect(r.error).toContain("not found");
    expect(verifyPledgeObject(null, expected).ok).toBe(false);
  });
  it("normalizes short coin addresses in types", () => {
    expect(normalizeMoveType("0x2::sui::SUI")).toBe("0x" + "0".repeat(63) + "2::sui::sui");
  });
});

describe("demo money caps", () => {
  const demoGoal = (partial: Partial<Goal> = {}) => goal({ demo: true, ...partial });
  it("allows the first demo goal and blocks a second active one", () => {
    expect(demoCapError([], { userId: "u1", ip: "1.2.3.4" })).toBeNull();
    const err = demoCapError([demoGoal()], { userId: "u1", ip: "1.2.3.4" });
    expect(err).toContain("already have an active demo goal");
  });
  it("frees the slot once the demo goal is finished", () => {
    expect(demoCapError([demoGoal({ status: "cancelled" })], { userId: "u1", ip: "1.2.3.4" })).toBeNull();
    expect(demoCapError([demoGoal({ status: "completed" })], { userId: "u1", ip: "1.2.3.4" })).toBeNull();
  });
  it("caps fresh demo users from the same connection", () => {
    const goals = Array.from({ length: DEMO_CAPS.activePerIp }, (_, i) =>
      demoGoal({ id: `g${i}`, userId: `other${i}`, createdIp: "1.2.3.4" }));
    expect(demoCapError(goals, { userId: "fresh", ip: "1.2.3.4" })).toContain("this connection");
  });
  it("caps daily demo creation per user", () => {
    const goals = Array.from({ length: DEMO_CAPS.createdPerUserPerDay }, (_, i) =>
      demoGoal({ id: `g${i}`, status: "cancelled" }));
    expect(demoCapError(goals, { userId: "u1", ip: "9.9.9.9" })).toContain("Daily demo goal limit");
  });
  it("balance guard keeps a fee reserve", () => {
    expect(demoBalanceOk(60_000_000n, 3_000_000n)).toBe(true);
    expect(demoBalanceOk(10_000_000n, 3_000_000n)).toBe(false);
  });
});

describe("postgres state store", () => {
  it("round-trips state through a pool and creates its table", async () => {
    const rows = new Map<string, unknown>();
    const queries: string[] = [];
    const pool = { query: vi.fn(async (sql: string, params?: unknown[]) => {
      queries.push(sql);
      if (sql.startsWith("insert")) rows.set("main", JSON.parse(String(params![0])));
      if (sql.startsWith("select")) return { rows: rows.has("main") ? [{ data: rows.get("main") }] : [] };
      return { rows: [] };
    }) };
    const store = createPgStateStore<{ goals: string[] }>(pool);
    expect(await store.load()).toBeNull();
    await store.save({ goals: ["g1"] });
    expect(await store.load()).toEqual({ goals: ["g1"] });
    expect(queries.some((q) => q.includes("create table if not exists kanji_app_state"))).toBe(true);
  });
  it("uses SSL for Supabase connection strings", () => {
    expect(pgSslOptions("postgresql://u:p@aws-0.pooler.supabase.com:6543/postgres")).toEqual({ rejectUnauthorized: false });
    expect(pgSslOptions("postgresql://u:p@localhost:5432/db")).toBeUndefined();
  });
});

describe("sign-in signature verification", () => {
  it("passes a real client to the verifier, never undefined", async () => {
    const { Ed25519Keypair } = await import("@mysten/sui/keypairs/ed25519");
    const kp = new Ed25519Keypair();
    const message = "Sign in to Kanji. Code: test";
    const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(message));
    const seen: Record<string, unknown>[] = [];
    const stubClient = { core: { verifySignature: async (args: Record<string, unknown>) => {
      seen.push(args);
      return { valid: true };
    } } };
    await verifySignInSignature(message, signature, kp.toSuiAddress(), stubClient);
    expect(seen).toHaveLength(1);
    expect(seen[0].address).toBe(kp.toSuiAddress());
    expect(seen[0].signature).toBe(signature);
  });
  it("rejects when the node says the signature is invalid", async () => {
    const { Ed25519Keypair } = await import("@mysten/sui/keypairs/ed25519");
    const kp = new Ed25519Keypair();
    const { signature } = await kp.signPersonalMessage(new TextEncoder().encode("x"));
    const stubClient = { core: { verifySignature: async () => ({ valid: false, reason: "bad" }) } };
    await expect(verifySignInSignature("x", signature, kp.toSuiAddress(), stubClient)).rejects.toThrow();
  });
});

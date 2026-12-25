import { describe, expect, it, vi, afterEach } from "vitest";
import { GRACE_MS, graceState, settleTimeReached, disputeWindowOpen } from "../lib/grace";
import { disputeOpenError, hasOpenDispute } from "../lib/disputes";
import { expeditionJoinError, vouchError, EXPEDITION_CAP } from "../lib/expeditions";
import { validateVoiceUpload, parseTranscriptJson, aiTranscribe } from "../lib/ai";
import { checkReviewerAuth } from "../lib/reviewer-auth";
import type { Goal, State } from "../lib/store";

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: "g1",
  userId: "reader1",
  bookId: "alice",
  bookTitle: "Alice",
  totalPages: 10,
  pledgeMicro: 10_000_000,
  milestones: [
    { index: 0, startPage: 1, endPage: 5, deadline: new Date().toISOString(), shareMicro: 5_000_000, status: "open" },
    { index: 1, startPage: 6, endPage: 10, deadline: new Date().toISOString(), shareMicro: 5_000_000, status: "open" },
  ],
  createdAt: new Date().toISOString(),
  goalEnd: new Date().toISOString(),
  finalDeadline: new Date(Date.now() - 1000).toISOString(),
  status: "active",
  demo: false,
  onChain: { onChain: true, pledgeId: "0xabc", note: "" },
  returnedMicro: 0,
  charityMicro: 0,
  pagesRead: [],
  skimmedPages: [],
  bookmarks: [],
  currentPage: 1,
  ...over,
});

const state = (over: Partial<State> = {}): State =>
  ({
    users: [],
    goals: [],
    sessions: [],
    pageReads: [],
    checkins: [],
    appeals: [],
    clubs: [],
    disputes: [],
    vouches: [],
    journal: [],
    remindersSent: [],
    outageExtendedFor: [],
    ...over,
  }) as State;

describe("48-hour grace", () => {
  it("settle opens only after final deadline plus 48 hours", () => {
    const g = goal();
    const final = Date.parse(g.finalDeadline);
    expect(settleTimeReached(g, final + GRACE_MS - 1)).toBe(false);
    expect(settleTimeReached(g, final + GRACE_MS + 1)).toBe(true);
    expect(graceState(g, final + 1000).inGrace).toBe(true);
    expect(disputeWindowOpen(g, final + GRACE_MS - 1)).toBe(true);
    expect(disputeWindowOpen(g, final + GRACE_MS + 1)).toBe(false);
  });
});

describe("disputes", () => {
  it("opens in grace, blocks duplicates, passed and pending milestones", () => {
    const g = goal();
    expect(disputeOpenError(state(), g, 0)).toBeNull();
    const s = state({
      disputes: [
        {
          id: "d1", userId: "reader1", goalId: "g1", milestoneIndex: 0, reason: "x",
          status: "open", createdAt: "", onChain: { onChain: true, note: "" },
        },
      ],
    });
    expect(disputeOpenError(s, g, 0)?.status).toBe(409);
    expect(hasOpenDispute(s, "g1")).toBe(true);
    const passed = goal();
    passed.milestones[0].status = "passed";
    expect(disputeOpenError(state(), passed, 0)?.error).toMatch(/already passed/);
    const pending = goal();
    pending.milestones[0].status = "pending-payout";
    expect(disputeOpenError(state(), pending, 0)?.error).toMatch(/pending/);
  });

  it("window closes after grace", () => {
    const g = goal({ finalDeadline: new Date(Date.now() - GRACE_MS - 1000).toISOString() });
    expect(disputeOpenError(state(), g, 0)?.error).toMatch(/grace period/);
  });

  it("reviewer gate fails closed and rejects wrong secret", () => {
    const old = process.env.REVIEWER_SECRET;
    delete process.env.REVIEWER_SECRET;
    expect(checkReviewerAuth(new Request("http://x")).status).toBe(503);
    process.env.REVIEWER_SECRET = "test-secret";
    expect(
      checkReviewerAuth(new Request("http://x", { headers: { "x-reviewer-secret": "nope" } })).status,
    ).toBe(401);
    expect(
      checkReviewerAuth(new Request("http://x", { headers: { "x-reviewer-secret": "test-secret" } })).ok,
    ).toBe(true);
    if (old === undefined) delete process.env.REVIEWER_SECRET;
    else process.env.REVIEWER_SECRET = old;
  });
});

describe("expedition vouches", () => {
  const club = {
    id: "exp1", name: "Alice climbers", bookId: "alice",
    members: ["reader1", "mate1"], note: "", cap: EXPEDITION_CAP,
  };
  it("member can vouch; self, non-member and duplicate cannot", () => {
    const g = goal();
    const s = state({ clubs: [club] });
    expect(vouchError(s, { expeditionId: "exp1", fromUserId: "mate1", goal: g, milestoneIndex: 0 })).toBeNull();
    expect(vouchError(s, { expeditionId: "exp1", fromUserId: "reader1", goal: g, milestoneIndex: 0 })?.error).toMatch(/yourself/);
    expect(vouchError(s, { expeditionId: "exp1", fromUserId: "outsider", goal: g, milestoneIndex: 0 })?.status).toBe(403);
    const s2 = state({
      clubs: [club],
      vouches: [{ id: "v1", expeditionId: "exp1", fromUserId: "mate1", toUserId: "reader1", goalId: "g1", milestoneIndex: 0, at: "" }],
    });
    expect(vouchError(s2, { expeditionId: "exp1", fromUserId: "mate1", goal: g, milestoneIndex: 0 })?.status).toBe(409);
  });

  it("vouch validation never touches payout state", () => {
    const g = goal();
    const before = JSON.stringify(g.milestones);
    vouchError(state({ clubs: [club] }), { expeditionId: "exp1", fromUserId: "mate1", goal: g, milestoneIndex: 0 });
    expect(JSON.stringify(g.milestones)).toBe(before);
    expect(g.returnedMicro).toBe(0);
  });

  it("expedition cap is enforced", () => {
    const full = { ...club, members: Array.from({ length: EXPEDITION_CAP }, (_, i) => `u${i}`) };
    expect(expeditionJoinError(full, "newcomer")).toMatch(/full/);
    expect(expeditionJoinError(full, "u0")).toBeNull();
  });
});

describe("voice check-in", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("validates mime type and size", () => {
    expect(validateVoiceUpload("audio/webm;codecs=opus", 1000)).toEqual({ ok: true, mimeType: "audio/webm" });
    expect(validateVoiceUpload("video/mp4", 1000).ok).toBe(false);
    expect(validateVoiceUpload("audio/wav", 0).ok).toBe(false);
    expect(validateVoiceUpload("audio/wav", 99 * 1024 * 1024).ok).toBe(false);
  });

  it("parses transcript JSON and rejects empty", () => {
    expect(parseTranscriptJson({ transcript: " Alice fell down the hole. " })).toBe("Alice fell down the hole.");
    expect(() => parseTranscriptJson({ transcript: " " })).toThrow();
    expect(() => parseTranscriptJson(null)).toThrow();
  });

  it("transcribes through mocked Gemini audio", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const fetchMock = vi.fn(async (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body);
      const parts = body.contents[0].parts;
      expect(parts[1].inlineData.mimeType).toBe("audio/wav");
      expect(parts[1].inlineData.data.length).toBeGreaterThan(0);
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ transcript: "Alice followed the rabbit." }) }] } }],
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    const out = await aiTranscribe(new Uint8Array([1, 2, 3]), "audio/wav", "What happened?");
    expect(out).toBe("Alice followed the rabbit.");
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

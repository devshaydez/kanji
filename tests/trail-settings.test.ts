import { describe, expect, it } from "vitest";
import { trailPath, trailPoint } from "../frontend/trail";
import { mountainState } from "../lib/lofi";
import { normalizeSettings, patchSettings } from "../lib/settings";
import type { Goal } from "../lib/store";

const goal = (partial: Partial<Goal> = {}): Goal => ({
  id: "g1", userId: "u1", bookId: "alice", bookTitle: "Alice", totalPages: 100,
  pledgeMicro: 10_000_000,
  milestones: [0, 1, 2, 3].map((i) => ({
    index: i, startPage: i * 25 + 1, endPage: (i + 1) * 25,
    deadline: "2027-01-01T00:00:00.000Z", shareMicro: 2_500_000, status: "open",
  })),
  createdAt: "2026-12-27T00:00:00.000Z", goalEnd: "2027-01-01T00:00:00.000Z",
  finalDeadline: "2027-01-04T00:00:00.000Z", status: "active", demo: true,
  onChain: { note: "demo" }, returnedMicro: 0, charityMicro: 0,
  pagesRead: [], skimmedPages: [], bookmarks: [], currentPage: 1, ...partial,
});

describe("live trail position", () => {
  it("walks between camps as pages count, before any pass", () => {
    const state = mountainState(goal({ pagesRead: Array.from({ length: 13 }, (_, i) => i + 1) }));
    expect(state.campsReached).toBe(0);
    expect(state.heightPercent).toBe(0);
    expect(state.trailPercent).toBeGreaterThan(12);
    expect(state.trailPercent).toBeLessThan(25);
    expect(state.pagesCounted).toBe(13);
    expect(state.currentCampPagesCounted).toBe(13);
    expect(state.label).toContain("walking to camp 1");
  });

  it("caps just short of the camp until the pass confirms", () => {
    const read = Array.from({ length: 25 }, (_, i) => i + 1);
    const pending = goal({ pagesRead: read });
    pending.milestones[0].status = "pending-payout";
    expect(mountainState(pending).trailPercent).toBeLessThan(25);
    const passed = goal({ pagesRead: read });
    passed.milestones[0].status = "passed";
    expect(mountainState(passed).trailPercent).toBe(25);
  });

  it("interpolates continuously along the trail", () => {
    expect(trailPoint(0)[0]).toBeCloseTo(53.48, 1);
    expect(trailPoint(0)[1]).toBeCloseTo(98.79, 1);
    expect(trailPoint(100)[0]).toBeCloseTo(58.38, 1);
    expect(trailPoint(100)[1]).toBeCloseTo(26.25, 1);
    const mid = trailPoint(12.5);
    expect(mid[1]).toBeLessThan(98);
    expect(mid[1]).toBeGreaterThan(77);
    expect(trailPath(50).split(" ").length).toBeGreaterThan(10);
    expect(trailPoint(Number.NaN)).toEqual(trailPoint(0));
  });
});

describe("account settings", () => {
  it("back-fills new fields for older accounts", () => {
    const s = normalizeSettings({ reminders: false } as never);
    expect(s.reminders).toBe(false);
    expect(s.reminderKinds.readingDay).toBe(true);
    expect(s.readingDays).toEqual([]);
    expect(s.sessionMinutes).toBe(20);
    expect(s.onboardingCompleted).toBe(false);
  });

  it("validates patches and ignores unknown fields", () => {
    const s = patchSettings(undefined, {
      reminderKinds: { deadlineSoon: false },
      readingGenres: ["Fiction", "Fiction", "  "],
      readingDays: ["Mon", "Wed"],
      sessionMinutes: 999,
      reminderTime: "25:99",
      onboardingCompleted: true,
      hacker: true,
    });
    expect(s.reminderKinds.deadlineSoon).toBe(false);
    expect(s.reminderKinds.readingDay).toBe(true);
    expect(s.readingGenres).toEqual(["Fiction"]);
    expect(s.readingDays).toEqual(["Mon", "Wed"]);
    expect(s.sessionMinutes).toBe(180);
    expect(s.reminderTime).toBe("19:00");
    expect(s.onboardingCompleted).toBe(true);
    expect(s).not.toHaveProperty("hacker");
  });
});

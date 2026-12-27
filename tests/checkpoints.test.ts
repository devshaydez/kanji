import { describe, expect, it } from "vitest";
import {
  checkpointPercents,
  checkpointSpots,
  clampCheckpointCount,
  suggestedCheckpointCount,
  watchStops,
} from "../frontend/checkpoints";

describe("mountain checkpoints follow the goal", () => {
  it("increases with slower pace, longer climb and bigger pledge", () => {
    const base = { pages: 167, perSession: 15, readingDaysPerWeek: 3, durationDays: 28, pledgeDollars: 10 };
    expect(suggestedCheckpointCount(base)).toBe(4);
    expect(suggestedCheckpointCount({ ...base, perSession: 5 })).toBe(9);
    expect(suggestedCheckpointCount({ ...base, perSession: 50 })).toBe(2);
    expect(suggestedCheckpointCount({ ...base, durationDays: 70 })).toBe(6);
    expect(suggestedCheckpointCount({ ...base, durationDays: 14 })).toBe(3);
    expect(suggestedCheckpointCount({ ...base, readingDaysPerWeek: 7 })).toBeLessThan(4);
    expect(suggestedCheckpointCount({ ...base, pledgeDollars: 20 })).toBe(5);
    expect(suggestedCheckpointCount({ ...base, pledgeDollars: 5 })).toBe(3);
  });

  it("stays within 2 to 10 and never past the page count", () => {
    expect(suggestedCheckpointCount({ pages: 900, perSession: 5, durationDays: 365, pledgeDollars: 20 })).toBe(10);
    expect(suggestedCheckpointCount({ pages: 3, perSession: 50 })).toBe(2);
    expect(clampCheckpointCount(99, 167)).toBe(10);
    expect(clampCheckpointCount(0, 167)).toBe(2);
    expect(clampCheckpointCount(7, 5)).toBe(5);
  });

  it("places 2, 4, 7 and 10 checkpoints up the trail without label collisions", () => {
    for (const count of [2, 4, 7, 10]) {
      const spots = checkpointSpots(count);
      expect(spots).toHaveLength(count);
      // Every checkpoint higher than the one before, summit at the top.
      for (let i = 1; i < count; i++) expect(spots[i].y).toBeLessThan(spots[i - 1].y);
      expect(spots[count - 1].y).toBeCloseTo(26.25, 0);
      // Dense mountains go compact so one-line labels cannot overlap:
      // neighbouring labels are either on opposite sides or a full
      // compact-label height apart vertically.
      expect(spots.every((s) => s.compact === (count > 6))).toBe(true);
      for (let i = 1; i < count; i++) {
        const apart = Math.abs(spots[i].y - spots[i - 1].y);
        if (spots[i].side === spots[i - 1].side) expect(apart).toBeGreaterThan(6);
      }
      for (const s of spots) {
        expect(s.x).toBeGreaterThan(35);
        expect(s.x).toBeLessThan(75);
      }
    }
    const lantern = checkpointPercents(4);
    expect(lantern[3]).toBe(100);
    expect(lantern[0]).toBeCloseTo(7.64, 1);
    expect(lantern[1]).toBeCloseTo(42.8, 1);
    expect(lantern[2]).toBeCloseTo(63.56, 1);
    expect(checkpointPercents(2)).toEqual([50, 100]);
  });

  it("watch climb stops at each checkpoint, then the live position", () => {
    const stops = watchStops(4, 100);
    expect(stops.map((s) => s.checkpoint)).toEqual([0, 1, 2, 3]);
    expect(stops[3].percent).toBe(100);
    const mid = watchStops(4, 50);
    expect(mid.map((s) => s.checkpoint)).toEqual([0, 1, null]);
    expect(mid[2].percent).toBe(50);
    expect(watchStops(10, 100)).toHaveLength(10);
    expect(watchStops(7, 10)).toEqual([{ percent: 10, checkpoint: null }]);
    expect(watchStops(2, 0)).toEqual([{ percent: 0, checkpoint: null }]);
  });
});

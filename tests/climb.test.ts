import { describe, expect, it } from "vitest";
import { SHEET, TOTAL_U, campUs, leg, pointAt } from "../frontend/climb";

describe("Shay final climb engine", () => {
  it("four milestones sit at lantern camps, start 0 summit last", () => {
    const camps = campUs(4);
    expect(camps).toHaveLength(5);
    expect(camps[0]).toBe(0);
    expect(camps[4]).toBe(TOTAL_U);
    for (let i = 1; i < camps.length; i++) expect(camps[i]).toBeGreaterThan(camps[i - 1]);
  });
  it("other milestone counts space camps along PATH", () => {
    for (const count of [2, 3, 7, 10]) {
      const camps = campUs(count);
      expect(camps).toHaveLength(count + 1);
      expect(camps[count]).toBe(TOTAL_U);
      expect(camps[1]).toBeCloseTo(TOTAL_U / count, 5);
    }
  });
  it("legs start and end on the standing frame, whole cycles", () => {
    const camps = campUs(4);
    const walk = leg(camps[0], camps[1]);
    expect(walk.at(0)).toEqual({ u: camps[0], frame: SHEET.rest });
    expect(walk.at(walk.time).frame).toBe(SHEET.rest);
    expect(walk.at(walk.time).u).toBeCloseTo(camps[1], 5);
    const mid = walk.at(walk.time / 2);
    expect(mid.u).toBeGreaterThan(camps[0]);
    expect(mid.u).toBeLessThan(camps[1]);
  });
  it("path runs bottom to summit lantern", () => {
    expect(pointAt(0)).toEqual([600, 1385]);
    expect(pointAt(TOTAL_U)).toEqual([655, 368]);
  });
});

describe("climb replay", () => {
  it("dashboard mountain replay is repeatable in one tap", async () => {
    const { readFileSync } = await import("fs");
    const climb = readFileSync("components/Climb.tsx", "utf8");
    expect(climb).toContain("Watch Yeti climb again");
    expect(climb).toContain("setReplayed(true)");
    expect(climb).toContain("sceneRef.current = { u: 0, frame: SHEET.rest }");
    const dashboard = readFileSync("app/dashboard/page.tsx", "utf8");
    expect(dashboard).toContain('onClick={() => setView("climb")}');
    expect(dashboard).toContain("autoReplay");
    expect(dashboard).toContain("See climb");
    const checkin = readFileSync("components/CheckIn.tsx", "utf8");
    expect(checkin).toContain("<Climb");
  });
});

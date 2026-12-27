import { describe, expect, it } from "vitest";
import { LOFI_COPY, LOFI_TRAITS, LOFI_VOICE, campName, lofiLine } from "../lib/personality";
import { TAGLINE, reminderCopy } from "../lib/lofi";

const BANNED = /\b(wallet|gas|token|bet|gambling)\b/i;
const SHAMING = /\b(lazy|shame|failed again|disappoint|you should have|no excuse|behind everyone)\b/i;

describe("Lofi personality", () => {
  it("tagline exact", () => {
    expect(TAGLINE).toBe("Bet on yourself. Rebuild your reading habit with the Yeti.");
  });
  it("copy bank: every state varied, no banned or shaming words, no em dashes", () => {
    for (const [state, lines] of Object.entries(LOFI_COPY)) {
      expect(lines.length, state).toBeGreaterThanOrEqual(3);
      expect(new Set(lines).size, state).toBe(lines.length);
      for (const line of lines) {
        expect(line, state).not.toMatch(BANNED);
        expect(line, state).not.toMatch(SHAMING);
        expect(line, state).not.toContain("—");
      }
    }
  });
  it("missed day keeps the waiting-at-camp line in rotation", () => {
    expect(LOFI_COPY["missed-day"].some((l) => l.startsWith("Lofi's waiting at camp"))).toBe(true);
    expect(reminderCopy({ bookTitle: "Alice", overdue: true, seed: "u1" }).title).toBe("Lofi's waiting at camp");
  });
  it("rotation is deterministic per reader and varies across readers", () => {
    expect(lofiLine("reminder", "reader-a", "Alice")).toBe(lofiLine("reminder", "reader-a", "Alice"));
    const seen = new Set(Array.from({ length: 30 }, (_, i) => lofiLine("reminder", `reader-${i}`, "Alice")));
    expect(seen.size).toBeGreaterThan(1);
    expect(lofiLine("summit", "reader-a", "Alice")).not.toContain("{book}");
    expect(LOFI_COPY.summit.some((l) => l.includes("{book}"))).toBe(true);
  });
  it("voice prompt carries traits and bans", () => {
    for (const t of LOFI_TRAITS) expect(LOFI_VOICE).toContain(t);
    expect(LOFI_VOICE).toMatch(/Never shame/);
    expect(LOFI_VOICE).toMatch(/Flurry/);
  });
  it("camp names climb basecamp to summit", () => {
    expect(campName(0, 5)).toBe("Basecamp");
    expect(campName(5, 5)).toBe("Summit");
    expect(campName(2, 5)).toMatch(/Camp/);
  });
});

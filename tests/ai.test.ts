import { describe, expect, it } from "vitest";
import { validateAiJson, computeVerdict, practiceQuestions, practiceScore } from "../lib/ai";
import { stripGutenberg, paginate } from "../lib/books-text";
describe("AI JSON validation", () => {
  it("accepts a valid verdict shape", () => {
    const v = validateAiJson({ score: { accuracy: 2, detail: 1, consistency: 2 }, pass: true, reasons: ["specific"], next_question: "" });
    expect(v.score.accuracy).toBe(2); expect(v.nextQuestion).toBeUndefined();
  });
  it("rejects out of range scores", () => { expect(() => validateAiJson({ score: { accuracy: 3, detail: 1, consistency: 1 } })).toThrow(); });
  it("rejects missing score and non-objects", () => { expect(() => validateAiJson({})).toThrow(); expect(() => validateAiJson("nope")).toThrow(); });
});
describe("pass computation", () => {
  it("passes at 60 percent, server computed", () => {
    const v = computeVerdict({ score: { accuracy: 2, detail: 1, consistency: 1 }, reasons: [] });
    expect(v.percent).toBe(67); expect(v.pass).toBe(true); expect(v.borderline).toBe(false);
  });
  it("borderline is 50 to 59 percent", () => {
    const v = computeVerdict({ score: { accuracy: 1, detail: 1, consistency: 1 }, reasons: [] });
    expect(v.percent).toBe(50); expect(v.pass).toBe(false); expect(v.borderline).toBe(true);
  });
  it("clear fail is not borderline", () => {
    const v = computeVerdict({ score: { accuracy: 0, detail: 1, consistency: 0 }, reasons: [] });
    expect(v.pass).toBe(false); expect(v.borderline).toBe(false);
  });
});
describe("practice mode", () => {
  const excerpt = "The rabbit hurried through the garden carrying a pocket watch and muttering about being late for an important appointment. Alice followed him down the hole because curiosity was stronger than caution that afternoon. The hall below was full of locked doors and a tiny golden key on a glass table.";
  it("makes three questions from the text", () => { expect(practiceQuestions(excerpt)).toHaveLength(3); });
  it("scores detailed answers above vague ones", () => {
    const good = practiceScore(["The rabbit carried a pocket watch through the garden and Alice followed him down the hole into a hall of locked doors with a golden key."], excerpt);
    const vague = practiceScore(["It was interesting and things happened."], excerpt);
    expect(good.percent).toBeGreaterThan(vague.percent);
  });
});
describe("book text", () => {
  it("strips Gutenberg header and footer", () => {
    const raw = "header junk\n*** START OF THE PROJECT GUTENBERG EBOOK X ***\nReal text here.\n*** END OF THE PROJECT GUTENBERG EBOOK X ***\nfooter";
    expect(stripGutenberg(raw)).toBe("Real text here.");
  });
  it("paginates at about 450 words", () => {
    const pages = paginate(Array.from({ length: 1000 }, () => "word").join(" "));
    expect(pages).toHaveLength(3);
  });
});

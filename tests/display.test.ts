import { describe, expect, it } from "vitest";
import { bookLengthLabel, bookLengthShort, dollars, previewText, sourceLabel } from "../frontend/format";
import { mergeBook } from "../frontend/data";
import { BOOKS, publicBook } from "../lib/books-data";
import type { Book as ApiBook } from "../client/index";

describe("book display guards", () => {
  it("every catalogue book carries page and minute estimates", () => {
    for (const book of BOOKS) {
      const view = publicBook(book);
      expect(view.approxPages).toBeGreaterThan(0);
      expect(view.approxMinutes).toBeGreaterThan(0);
      expect(bookLengthLabel(view.approxPages, view.approxMinutes)).not.toMatch(/NaN|undefined/);
    }
    const frankenstein = publicBook(BOOKS.find((b) => b.id === "frankenstein")!);
    expect(frankenstein.approxPages).toBe(167);
    expect(bookLengthLabel(frankenstein.approxPages, frankenstein.approxMinutes)).toBe(
      "About 167 pages, about 5 hours of reading. Lengths are approximate.",
    );
  });

  it("missing or broken fields derive or hide, never NaN or blank", () => {
    expect(bookLengthLabel(undefined, undefined)).toBe("");
    expect(bookLengthLabel(Number.NaN, Number.NaN)).toBe("");
    expect(bookLengthLabel(167, undefined)).toContain("167 pages");
    expect(bookLengthLabel(undefined, 326)).toContain("5 hours");
    expect(bookLengthShort(0, 0)).toBe("");
    expect(dollars(Number.NaN)).toBe("$0.00");
    const merged = mergeBook({
      id: "frankenstein", title: "Frankenstein", author: "Mary Shelley", category: "Gothic",
      approxWords: 75000, blurb: "",
    } as ApiBook);
    expect(merged.pages).toBe(167);
    expect(merged.minutes).toBe(326);
  });

  it("raw storage ids become a short label", () => {
    expect(sourceLabel("walrus:OWmjrWfmnhq3vX03Ux5-tMBmN5HQebXJWdhWQ3ZUwBQ")).toBe("Stored on Walrus testnet.");
    expect(sourceLabel("gutenberg")).toBe("Source text from Project Gutenberg.");
    expect(sourceLabel("something-else")).toBe("");
    expect(sourceLabel(undefined)).toBe("");
  });

  it("preview starts at the book, not the stored licence header", () => {
    const page =
      "Frankenstein by Mary Shelley Public domain text from Project Gutenberg. " +
      "The Project Gutenberg licence header is kept with the source text. " +
      "Project Gutenberg is a trademark of the Project Gutenberg Literary Archive Foundation; " +
      "Kanji is not affiliated with it. Frankenstein; or, the Modern Prometheus by Mary Wollstonecraft Shelley CONTENTS Letter 1";
    const preview = previewText(page, "Frankenstein", "Mary Shelley");
    expect(preview.startsWith("Frankenstein; or, the Modern Prometheus")).toBe(true);
    expect(preview).not.toMatch(/Public domain|licence header|not affiliated/);
    expect(previewText("Chapter 1. It was a bright day.", "Emma", "Jane Austen")).toBe("Chapter 1. It was a bright day.");
  });
});

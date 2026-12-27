import { describe, expect, it } from "vitest";
import { existsSync } from "fs";
import path from "path";
import { BOOKS, publicBook } from "../lib/books-data";
import { mergeBook, mountain } from "../frontend/data";

describe("book covers", () => {
  it("every catalogue book has its own cover, never the mountain art", () => {
    const covers = BOOKS.map((b, i) => mergeBook(publicBook(b) as never, i).cover);
    expect(covers).toHaveLength(18);
    expect(new Set(covers).size).toBe(18);
    for (const cover of covers) {
      expect(cover).not.toBe(mountain);
      expect(existsSync(path.join(process.cwd(), "public", cover)), cover).toBe(true);
    }
  });
});

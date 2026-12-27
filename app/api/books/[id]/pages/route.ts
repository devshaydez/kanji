import { json, err } from "@/lib/http";
import { bookById, publicBook } from "@/lib/books-data";
import { fetchBookText } from "@/lib/books-text";
export const dynamic = "force-dynamic";
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const book = bookById(id);
  if (!book) return err("Book not found", 404);
  const q = new URL(req.url).searchParams;
  const from = Math.max(1, Number(q.get("from") || 1));
  const count = Math.min(20, Math.max(1, Number(q.get("count") || 1)));
  try {
    const text = await fetchBookText(book);
    const pages = text.pages.slice(from - 1, from - 1 + count).map((t, i) => ({ page: from + i, text: t, words: t.split(/\s+/).filter(Boolean).length }));
    return json({ book: publicBook(book), totalPages: text.pages.length, source: text.source, licence: text.licence, pages });
  } catch (e) { return err(e instanceof Error ? e.message : "Could not load the book", 502); }
}

import { json } from "@/lib/http";
import { BOOKS, LICENCE_NOTE, estMinutes, estPages } from "@/lib/books-data";
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const search = (q.get("q") || "").toLowerCase();
  const category = q.get("category") || "";
  const books = BOOKS.filter((b) => (!search || `${b.title} ${b.author}`.toLowerCase().includes(search)) && (!category || b.category === category))
    .map((b) => ({ ...b, approxPages: estPages(b), approxMinutes: estMinutes(b), wordCountLabel: "approximate" }));
  return json({ books, categories: [...new Set(BOOKS.map((b) => b.category))], licenceNote: LICENCE_NOTE });
}

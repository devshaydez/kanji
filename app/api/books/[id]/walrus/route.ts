import { json, err, rateLimit, clientKey } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { bookById } from "@/lib/books-data";
import { fetchBookText, uploadToWalrus } from "@/lib/books-text";
export const dynamic = "force-dynamic";
/** Uploads this book's full text to Walrus testnet and records blobId + endEpoch in the response. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("walrus-upload", user.id || clientKey(req), 5, 3600_000);
  if (limited) return limited;
  const { id } = await ctx.params;
  const book = bookById(id);
  if (!book) return err("Book not found", 404);
  try {
    const text = await fetchBookText(book);
    const header = `${book.title} by ${book.author}\n${text.licence}\n\n`;
    const result = await uploadToWalrus(header + text.pages.join("\n\n"));
    return json({ bookId: id, blobId: result.blobId, endEpoch: result.endEpoch ?? null, note: "Add this to BOOKS_WALRUS_JSON or books-walrus.json so reading serves from Walrus." });
  } catch (e) { return err(e instanceof Error ? e.message : "Upload failed", 502); }
}

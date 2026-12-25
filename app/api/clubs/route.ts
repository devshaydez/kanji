import { json } from "@/lib/http";
import { getState } from "@/lib/store";
import { bookById } from "@/lib/books-data";
export const dynamic = "force-dynamic";
export async function GET() {
  const state = await getState();
  return json({ clubs: state.clubs.map((c) => ({ ...c, memberCount: c.members.length, bookTitle: bookById(c.bookId)?.title })) });
}

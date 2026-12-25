import { json } from "@/lib/http";
import { getState } from "@/lib/store";
import { bookById } from "@/lib/books-data";
import { EXPEDITION_KIND, expeditionName } from "@/lib/lofi";
export const dynamic = "force-dynamic";
export async function GET() {
  const state = await getState();
  return json({ kind: EXPEDITION_KIND, clubs: state.clubs.map((c) => ({ ...c, name: expeditionName(c.name), kind: EXPEDITION_KIND, memberCount: c.members.length, bookTitle: bookById(c.bookId)?.title })) });
}

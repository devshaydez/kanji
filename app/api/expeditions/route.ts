import { randomBytes } from "crypto";
import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState, uid, type Club } from "@/lib/store";
import { bookById } from "@/lib/books-data";
import { EXPEDITION_CAP, VOUCH_NOTE } from "@/lib/expeditions";
import { EXPEDITION_KIND, expeditionName } from "@/lib/lofi";
export const dynamic = "force-dynamic";

const view = (c: Club, userId?: string) => ({
  ...c,
  name: expeditionName(c.name),
  kind: EXPEDITION_KIND,
  memberCount: c.members.length,
  cap: c.cap ?? EXPEDITION_CAP,
  bookTitle: bookById(c.bookId)?.title,
  // Invite code only for members; it is the join key for private groups.
  inviteCode: userId && c.members.includes(userId) ? c.inviteCode : undefined,
});

export async function GET() {
  const user = await currentUser();
  const state = await getState();
  return json({
    kind: EXPEDITION_KIND,
    vouchNote: VOUCH_NOTE,
    expeditions: state.clubs.map((c) => view(c, user?.id)),
  });
}

/** Start a Yeti expedition: small group, same book, own pledges each. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("expeditions", user.id, 10, 3600_000);
  if (limited) return limited;
  const b = await body(req);
  const book = bookById(String(b.bookId || ""));
  if (!book) return err("Book not found", 404);
  const name = String(b.name || `${book.title} climbers`).trim().slice(0, 80);
  const club: Club = {
    id: uid(),
    name,
    bookId: book.id,
    members: [user.id],
    note: String(b.note || "Same book, own pledge each. Vouch for a fellow climber at each camp.").slice(0, 300),
    ownerId: user.id,
    inviteCode: randomBytes(6).toString("hex"),
    cap: EXPEDITION_CAP,
    createdAt: new Date().toISOString(),
  };
  const state = await getState();
  state.clubs.push(club);
  await saveState();
  return json({ expedition: view(club, user.id), vouchNote: VOUCH_NOTE }, 201);
}

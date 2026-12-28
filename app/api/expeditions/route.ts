import { randomBytes } from "crypto";
import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState, uid, type Club } from "@/lib/store";
import { bookById } from "@/lib/books-data";
import { EXPEDITION_CAP, VOUCH_NOTE } from "@/lib/expeditions";
import { EXPEDITION_KIND } from "@/lib/lofi";
import { groupView } from "@/lib/groups";
import { audit, canReadMaterial, materialBookId } from "@/lib/materials";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  const state = await getState();
  // Clear repeated test expeditions created by e2e/demo runs.
  let pruned = false;
  for (const c of state.clubs) {
    if (!c.removed && /^(Summit crew|Class climbers)( Yeti expedition)?$/.test(c.name)) { c.removed = true; pruned = true; }
  }
  if (pruned) await saveState();
  return json({
    kind: EXPEDITION_KIND,
    vouchNote: VOUCH_NOTE,
    expeditions: state.clubs.filter((c) => !c.removed).map((c) => groupView(state, c, user?.id)),
  });
}

/**
 * Start a Yeti expedition group. Creator sets the material (library
 * book or their upload), the schedule and the pledge amount, then
 * invites classmates with the invite code. Each member locks their
 * own pledge; one person missing never touches anyone else's money.
 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("expeditions", user.id, 10, 3600_000);
  if (limited) return limited;
  const b = await body(req);
  const state = await getState();
  let bookId = String(b.bookId || "");
  let title = "";
  let materialId: string | undefined;
  if (b.materialId) {
    const material = state.materials.find((m) => m.id === String(b.materialId));
    if (!material) return err("Material not found", 404);
    if (material.ownerId !== user.id)
      return err("Only the owner can start a group on uploaded material. Ask them to share it with your expedition.", 403);
    if (material.status === "removed") return err("That material was removed.", 409);
    materialId = material.id;
    bookId = materialBookId(material.id);
    title = material.title;
  } else {
    const book = bookById(bookId);
    if (!book) return err("Book not found", 404);
    title = book.title;
  }
  const pledgeDollars = Math.round(Number(b.pledgeDollars ?? 10) * 100) / 100;
  if (!Number.isFinite(pledgeDollars) || pledgeDollars <= 0)
    return err("Choose a group pledge amount above zero test dollars. There is no maximum.");
  const days = Array.isArray(b.days) ? b.days.map(String).slice(0, 7) : ["Mon", "Wed", "Fri"];
  const endDate = String(b.endDate || new Date(Date.now() + 14 * 86400_000).toISOString());
  if (!Number.isFinite(Date.parse(endDate)) || Date.parse(endDate) <= Date.now())
    return err("Pick an end date in the future for the group schedule.");
  const club: Club = {
    id: uid(),
    name: String(b.name || `${title} climbers`).trim().slice(0, 80),
    bookId,
    materialId,
    members: [user.id],
    note: String(b.note || "Same material, own pledge each. Vouch for a fellow climber at each camp.").slice(0, 300),
    ownerId: user.id,
    inviteCode: randomBytes(6).toString("hex"),
    cap: EXPEDITION_CAP,
    createdAt: new Date().toISOString(),
    schedule: {
      pagesPerSession: Math.min(100, Math.max(1, Number(b.pagesPerSession ?? 5))),
      days,
      endDate: new Date(endDate).toISOString(),
      milestoneCount: Math.min(12, Math.max(1, Number(b.milestoneCount ?? 4))),
    },
    pledgeDollars,
    invites: [],
  };
  state.clubs.push(club);
  if (materialId) {
    const material = state.materials.find((m) => m.id === materialId)!;
    if (!material.sharedExpeditionIds.includes(club.id)) material.sharedExpeditionIds.push(club.id);
    if (!material.memberUserIds.includes(user.id)) material.memberUserIds.push(user.id);
  }
  audit(state, user.id, "group.create", club.id, bookId);
  await saveState();
  return json({ expedition: groupView(state, club, user.id), vouchNote: VOUCH_NOTE }, 201);
}

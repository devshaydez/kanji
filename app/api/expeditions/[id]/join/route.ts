import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { expeditionJoinError, VOUCH_NOTE } from "@/lib/expeditions";
import { EXPEDITION_KIND, expeditionName } from "@/lib/lofi";
export const dynamic = "force-dynamic";
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const b = await body(req);
  const state = await getState();
  const clubId = (await ctx.params).id;
  const club = state.clubs.find((c) => c.id === clubId);
  if (!club) return err("Expedition not found", 404);
  // Seeded expeditions are open; member-created ones need the invite code.
  if (club.inviteCode && !club.members.includes(user.id) && String(b.inviteCode || "") !== club.inviteCode)
    return err("That invite code does not match this expedition. Ask a member for the current code.", 403);
  const problem = expeditionJoinError(club, user.id);
  if (problem) return err(problem, 409);
  if (!club.members.includes(user.id)) club.members.push(user.id);
  await saveState();
  return json({
    expedition: { ...club, name: expeditionName(club.name), kind: EXPEDITION_KIND, memberCount: club.members.length },
    vouchNote: VOUCH_NOTE,
    note: "You are in. Your pledge stays your own; fellow climbers can vouch for your check-ins.",
  });
}

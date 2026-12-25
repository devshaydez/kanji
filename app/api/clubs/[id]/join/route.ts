import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { EXPEDITION_KIND, expeditionName } from "@/lib/lofi";
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const goalIdParam = (await ctx.params).id;
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const club = state.clubs.find((c) => c.id === goalIdParam);
  if (!club) return err("Club not found", 404);
  if (!club.members.includes(user.id)) club.members.push(user.id);
  await saveState();
  return json({ club: { ...club, name: expeditionName(club.name), kind: EXPEDITION_KIND, memberCount: club.members.length } });
}

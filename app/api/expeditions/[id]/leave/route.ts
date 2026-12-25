import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { EXPEDITION_KIND, expeditionName } from "@/lib/lofi";
export const dynamic = "force-dynamic";
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const clubId = (await ctx.params).id;
  const club = state.clubs.find((c) => c.id === clubId);
  if (!club) return err("Expedition not found", 404);
  club.members = club.members.filter((m) => m !== user.id);
  await saveState();
  return json({
    expedition: { ...club, name: expeditionName(club.name), kind: EXPEDITION_KIND, memberCount: club.members.length, inviteCode: undefined },
    note: "You left the expedition. Your goal and pledge are untouched.",
  });
}

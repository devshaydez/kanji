import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { groupView } from "@/lib/groups";
import { audit, chainRemoveMember, materialAddress } from "@/lib/materials";
export const dynamic = "force-dynamic";
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const expeditionId = (await ctx.params).id;
  const state = await getState();
  const club = state.clubs.find((c) => c.id === expeditionId);
  if (!club) return err("Expedition not found", 404);
  club.members = club.members.filter((m) => m !== user.id);
  if (club.materialId) {
    const material = state.materials.find((m) => m.id === club.materialId);
    if (material && material.ownerId !== user.id) {
      material.memberUserIds = material.memberUserIds.filter((m) => m !== user.id);
      const addr = materialAddress(user);
      if (addr) { try { await chainRemoveMember(material, addr); } catch { /* local access already closed */ } }
    }
  }
  audit(state, user.id, "group.leave", club.id, "");
  await saveState();
  return json({
    expedition: groupView(state, club, user.id),
    note: "You left the expedition and lost access to its shared material. Your goal and pledge are untouched.",
  });
}

import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { groupProgress, groupView } from "@/lib/groups";
import { audit, chainRemoveMember, materialAddress } from "@/lib/materials";
export const dynamic = "force-dynamic";
/** Creator removes a member. Their pledge is never touched. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const b = await body(req);
  const expeditionId = (await ctx.params).id;
  const state = await getState();
  const club = state.clubs.find((c) => c.id === expeditionId);
  if (!club || club.removed) return err("Expedition not found", 404);
  if (club.ownerId !== user.id) return err("Only the group creator can remove members.", 403);
  const targetId = String(b.userId || "");
  if (targetId === club.ownerId) return err("The creator cannot be removed from their own group.", 400);
  if (!club.members.includes(targetId)) return err("That reader is not in this group.", 404);
  club.members = club.members.filter((m) => m !== targetId);
  if (club.materialId) {
    const material = state.materials.find((m) => m.id === club.materialId);
    const target = state.users.find((u) => u.id === targetId);
    if (material && material.ownerId !== targetId) {
      material.memberUserIds = material.memberUserIds.filter((m) => m !== targetId);
      const addr = target ? materialAddress(target) : null;
      if (addr) { try { await chainRemoveMember(material, addr); } catch { /* local access already closed */ } }
    }
  }
  audit(state, user.id, "group.member.remove", club.id, targetId);
  await saveState();
  return json({
    expedition: groupView(state, club, user.id),
    progress: groupProgress(state, club),
    note: "Member removed and material access closed. Their pledge is untouched; only they can cancel or settle it.",
  });
}

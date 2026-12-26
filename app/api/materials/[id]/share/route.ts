import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { audit, chainAddMember, materialAddress, materialView } from "@/lib/materials";
export const dynamic = "force-dynamic";
/** Owner shares material with an expedition they belong to. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const b = await body(req);
  const materialId = (await ctx.params).id;
  const state = await getState();
  const m = state.materials.find((x) => x.id === materialId);
  if (!m) return err("Material not found", 404);
  if (m.ownerId !== user.id) return err("Only the owner can share this material.", 403);
  if (m.status === "removed") return err("This material was removed and cannot be shared.", 409);
  const club = state.clubs.find((c) => c.id === String(b.expeditionId || ""));
  if (!club) return err("Expedition not found", 404);
  if (!club.members.includes(user.id)) return err("Join that expedition first, then share with it.", 403);
  if (!m.sharedExpeditionIds.includes(club.id)) m.sharedExpeditionIds.push(club.id);
  const digests: string[] = [];
  for (const memberId of club.members) {
    if (!m.memberUserIds.includes(memberId)) m.memberUserIds.push(memberId);
    const member = state.users.find((u) => u.id === memberId);
    const addr = member ? materialAddress(member) : null;
    if (addr && addr !== m.ownerAddress) {
      try { const d = await chainAddMember(m, addr); if (d) digests.push(d); } catch { /* API access stands; chain sync retried on join */ }
    }
  }
  audit(state, user.id, "material.share", m.id, club.id);
  await saveState();
  return json({ material: materialView(m, user.id), expeditionId: club.id, chainDigests: digests, note: "Shared. Members of that expedition can open it; nobody else can." });
}

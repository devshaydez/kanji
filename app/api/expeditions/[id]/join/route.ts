import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { expeditionJoinError, VOUCH_NOTE } from "@/lib/expeditions";
import { groupView } from "@/lib/groups";
import { audit, chainAddMember, materialAddress } from "@/lib/materials";
export const dynamic = "force-dynamic";
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const b = await body(req);
  const expeditionId = (await ctx.params).id;
  const state = await getState();
  const club = state.clubs.find((c) => c.id === expeditionId);
  if (!club || club.removed) return err("Expedition not found", 404);
  const code = String(b.inviteCode || "");
  const invite = (club.invites ?? []).find((i) => i.code === code && i.status === "pending");
  // Seeded expeditions are open; member-created ones need an invite code.
  if (club.inviteCode && !club.members.includes(user.id) && code !== club.inviteCode && !invite)
    return err("That invite code does not match this expedition. Ask a member for the current code.", 403);
  const problem = expeditionJoinError(club, user.id);
  if (problem) return err(problem, 409);
  const isNew = !club.members.includes(user.id);
  if (isNew) club.members.push(user.id);
  if (invite) { invite.status = "accepted"; invite.acceptedBy = user.id; }
  let chainDigest: string | null = null;
  if (club.materialId) {
    const material = state.materials.find((m) => m.id === club.materialId);
    if (material && material.status !== "removed") {
      if (!material.memberUserIds.includes(user.id)) material.memberUserIds.push(user.id);
      const addr = materialAddress(user);
      if (addr && addr !== material.ownerAddress) {
        try { chainDigest = await chainAddMember(material, addr); } catch { /* API access stands; chain sync can retry */ }
      }
    }
  }
  audit(state, user.id, "group.join", club.id, "");
  await saveState();
  return json({
    expedition: groupView(state, club, user.id),
    vouchNote: VOUCH_NOTE,
    materialAccessDigest: chainDigest,
    note: "You are in. Lock your own pledge from the group terms; your money stays yours, fellow climbers can vouch for your check-ins.",
  });
}

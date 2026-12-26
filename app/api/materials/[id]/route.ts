import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { audit, canReadMaterial, chainRemoveMaterial, materialView } from "@/lib/materials";
export const dynamic = "force-dynamic";
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const materialId = (await ctx.params).id;
  const state = await getState();
  const m = state.materials.find((x) => x.id === materialId);
  if (!m || !canReadMaterial(state, m, user.id)) return err("Material not found", 404);
  return json({ material: materialView(m, user.id) });
}
/** Owner removes their own material. Access closes on-chain at once. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const materialId = (await ctx.params).id;
  const state = await getState();
  const m = state.materials.find((x) => x.id === materialId);
  if (!m) return err("Material not found", 404);
  if (m.ownerId !== user.id) return err("Only the owner can remove this material. Report it instead.", 403);
  if (m.status === "removed") return json({ material: materialView(m, user.id), note: "Already removed." });
  let digest: string | null = null;
  try { digest = await chainRemoveMaterial(m); } catch (e) {
    return err(`Removal did not land on testnet: ${e instanceof Error ? e.message : "unknown"}. The material is still readable by its group.`, 502);
  }
  m.status = "removed"; m.removedAt = new Date().toISOString(); m.removedBy = user.id;
  audit(state, user.id, "material.remove.owner", m.id, digest ?? "local");
  await saveState();
  return json({
    material: materialView(m, user.id),
    onChain: { onChain: Boolean(digest), digest, explorer: digest ? `https://suiscan.xyz/testnet/tx/${digest}` : null },
    note: "Removed. Nobody can open it now. Goals already pledged on it keep their pledge; readers can cancel inside the cancel window, otherwise shares settle by the normal rules.",
  });
}

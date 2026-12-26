import { json, err } from "@/lib/http";
import { getState, saveState } from "@/lib/store";
import { checkReviewerAuth } from "@/lib/reviewer-auth";
import { audit, chainRestoreMaterial, materialView } from "@/lib/materials";
export const dynamic = "force-dynamic";
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = checkReviewerAuth(req);
  if (!auth.ok) return err(auth.error, auth.status);
  const materialId = (await ctx.params).id;
  const state = await getState();
  const m = state.materials.find((x) => x.id === materialId);
  if (!m) return err("Material not found", 404);
  let digest: string | null = null;
  try { digest = await chainRestoreMaterial(m); } catch (e) {
    return err(`Restore did not land on testnet: ${e instanceof Error ? e.message : "unknown"}`, 502);
  }
  m.status = "active"; m.removedAt = undefined; m.removedBy = undefined;
  for (const r of state.reports.filter((r) => r.materialId === m.id && r.status === "open")) {
    r.status = "dismissed"; r.resolvedAt = new Date().toISOString(); r.resolvedBy = "reviewer";
  }
  audit(state, "reviewer", "material.restore.admin", m.id, "");
  await saveState();
  return json({ material: materialView(m), onChain: { onChain: Boolean(digest), digest } });
}

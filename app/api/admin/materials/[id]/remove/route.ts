import { json, err, body } from "@/lib/http";
import { getState, saveState } from "@/lib/store";
import { checkReviewerAuth } from "@/lib/reviewer-auth";
import { audit, chainRemoveMaterial, materialView } from "@/lib/materials";
export const dynamic = "force-dynamic";
/** Reviewer removes reported material. Fails closed without the secret. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = checkReviewerAuth(req);
  if (!auth.ok) return err(auth.error, auth.status);
  const b = await body(req);
  const materialId = (await ctx.params).id;
  const state = await getState();
  const m = state.materials.find((x) => x.id === materialId);
  if (!m) return err("Material not found", 404);
  let digest: string | null = null;
  if (m.status !== "removed") {
    try { digest = await chainRemoveMaterial(m); } catch (e) {
      return err(`Removal did not land on testnet: ${e instanceof Error ? e.message : "unknown"}`, 502);
    }
    m.status = "removed"; m.removedAt = new Date().toISOString(); m.removedBy = "reviewer";
  }
  for (const r of state.reports.filter((r) => r.materialId === m.id && r.status === "open")) {
    r.status = "actioned"; r.resolvedAt = new Date().toISOString(); r.resolvedBy = "reviewer";
  }
  audit(state, "reviewer", "material.remove.admin", m.id, String(b.note || "").slice(0, 200));
  await saveState();
  return json({ material: materialView(m), onChain: { onChain: Boolean(digest), digest }, note: "Removed. Nobody can open it. Existing pledges keep their normal rules." });
}

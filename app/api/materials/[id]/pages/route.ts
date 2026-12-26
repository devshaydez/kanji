import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState } from "@/lib/store";
import { canReadMaterial, loadMaterialBundle, materialView } from "@/lib/materials";
export const dynamic = "force-dynamic";
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const materialId = (await ctx.params).id;
  const state = await getState();
  const m = state.materials.find((x) => x.id === materialId);
  if (!m || !canReadMaterial(state, m, user.id)) return err("Material not found", 404);
  const q = new URL(req.url).searchParams;
  const from = Math.max(1, Number(q.get("from") || 1));
  const count = Math.min(20, Math.max(1, Number(q.get("count") || 1)));
  try {
    const bundle = await loadMaterialBundle(m);
    const pages = bundle.pages.slice(from - 1, from - 1 + count)
      .map((t, i) => ({ page: from + i, text: t, words: m.pageWords[from - 1 + i] ?? 0 }));
    return json({ material: materialView(m, user.id), totalPages: m.totalPages, source: "seal-walrus", pages });
  } catch (e) { return err(e instanceof Error ? e.message : "Could not open this material", 502); }
}

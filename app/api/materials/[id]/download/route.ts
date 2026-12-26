import { err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState } from "@/lib/store";
import { canReadMaterial, loadMaterialBundle } from "@/lib/materials";
export const dynamic = "force-dynamic";
const MIME: Record<string, string> = { pdf: "application/pdf", epub: "application/epub+zip", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", text: "text/plain; charset=utf-8" };
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const materialId = (await ctx.params).id;
  const state = await getState();
  const m = state.materials.find((x) => x.id === materialId);
  if (!m || !canReadMaterial(state, m, user.id)) return err("Material not found", 404);
  try {
    const bundle = await loadMaterialBundle(m);
    const bytes = Buffer.from(bundle.originalBase64, "base64");
    return new Response(bytes, { headers: {
      "content-type": MIME[m.format] || "application/octet-stream",
      "content-disposition": `attachment; filename="${m.filename.replace(/["\\]/g, "")}"`,
      "x-content-sha256": m.sha256,
    } });
  } catch (e) { return err(e instanceof Error ? e.message : "Could not open this material", 502); }
}

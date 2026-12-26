import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState, uid } from "@/lib/store";
import { audit, chainReportMaterial } from "@/lib/materials";
export const dynamic = "force-dynamic";
/** Report material you can see. A person reviews; removal is separate. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("material-reports", user.id, 20, 3600_000);
  if (limited) return limited;
  const b = await body(req);
  const reason = String(b.reason || "").trim().slice(0, 500);
  if (!reason) return err("Say briefly what is wrong with this material.");
  const materialId = (await ctx.params).id;
  const state = await getState();
  const m = state.materials.find((x) => x.id === materialId);
  if (!m) return err("Material not found", 404);
  const report = { id: uid(), materialId: m.id, reporterId: user.id, reason, status: "open" as const, createdAt: new Date().toISOString() };
  state.reports.push(report);
  m.reportCount += 1;
  if (m.status === "active") m.status = "reported";
  let digest: string | null = null;
  try { digest = await chainReportMaterial(m); } catch { /* report stands locally; chain flag is best effort */ }
  audit(state, user.id, "material.report", m.id, reason.slice(0, 120));
  await saveState();
  return json({ report, onChain: { onChain: Boolean(digest), digest }, note: "Reported. A person reviews it. The material stays readable by its group until it is removed." }, 201);
}

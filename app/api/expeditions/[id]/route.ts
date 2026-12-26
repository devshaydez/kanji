import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState, uid } from "@/lib/store";
import { groupProgress, groupView } from "@/lib/groups";
import { VOUCH_NOTE } from "@/lib/expeditions";
import { audit } from "@/lib/materials";
export const dynamic = "force-dynamic";
/** Group detail with member progress. Members only for progress. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const expeditionId = (await ctx.params).id;
  const state = await getState();
  const club = state.clubs.find((c) => c.id === expeditionId);
  if (!club || club.removed) return err("Expedition not found", 404);
  const member = club.members.includes(user.id);
  return json({
    expedition: groupView(state, club, user.id),
    progress: member ? groupProgress(state, club) : null,
    vouchNote: VOUCH_NOTE,
    note: member ? undefined : "Join with an invite code to see member progress.",
  });
}
/** Report a group. A person reviews; pledges are never touched by a report. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("group-reports", user.id, 20, 3600_000);
  if (limited) return limited;
  const b = await body(req);
  if (b.action !== "report") return err("Unknown action");
  const reason = String(b.reason || "").trim().slice(0, 500);
  if (!reason) return err("Say briefly what is wrong with this group.");
  const expeditionId = (await ctx.params).id;
  const state = await getState();
  const club = state.clubs.find((c) => c.id === expeditionId);
  if (!club) return err("Expedition not found", 404);
  const report = { id: uid(), expeditionId: club.id, reporterId: user.id, reason, status: "open" as const, createdAt: new Date().toISOString() };
  state.reports.push(report);
  audit(state, user.id, "group.report", club.id, reason.slice(0, 120));
  await saveState();
  return json({ report, note: "Reported. A person reviews it. Member pledges are not touched by a report." }, 201);
}

import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState, uid, type Vouch } from "@/lib/store";
import { vouchError, vouchesFor, VOUCH_NOTE } from "@/lib/expeditions";
export const dynamic = "force-dynamic";
/**
 * Vouch for a fellow climber's milestone. Support signal only: it does
 * not pass the milestone, replace the AI check, or move money, and the
 * goal payout state is returned unchanged so that is visible.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("vouches", user.id, 60, 3600_000);
  if (limited) return limited;
  const expeditionId = (await ctx.params).id;
  const b = await body(req);
  const state = await getState();
  const goal = state.goals.find((g) => g.id === String(b.goalId || ""));
  if (!goal) return err("Goal not found", 404);
  const milestoneIndex = Number(b.milestoneIndex ?? -1);
  const problem = vouchError(state, { expeditionId, fromUserId: user.id, goal, milestoneIndex });
  if (problem) return err(problem.error, problem.status);
  const checkin = b.checkinId
    ? state.checkins.find((c) => c.id === String(b.checkinId) && c.goalId === goal.id)
    : state.checkins.filter((c) => c.goalId === goal.id && c.milestoneIndex === milestoneIndex).pop();
  const vouch: Vouch = {
    id: uid(),
    expeditionId,
    fromUserId: user.id,
    toUserId: goal.userId,
    goalId: goal.id,
    milestoneIndex,
    checkinId: checkin?.id,
    note: String(b.note || "").slice(0, 300) || undefined,
    at: new Date().toISOString(),
  };
  state.vouches.push(vouch);
  await saveState();
  return json(
    {
      vouch,
      vouchCount: vouchesFor(state, goal.id, milestoneIndex).length,
      milestoneStatus: goal.milestones[milestoneIndex].status,
      note: VOUCH_NOTE,
    },
    201,
  );
}

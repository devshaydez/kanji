import { json, err, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { attemptPayout } from "@/lib/payout";
import { decorateGoal, mountainState } from "@/lib/lofi";
export const dynamic = "force-dynamic";
/**
 * Retry record_pass for a check-in that already passed. Idempotent: once
 * a digest is stored, retrying changes nothing and returns the same
 * passed state. Never asks the reader to redo the check-in.
 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("retry-payout", user.id, 60, 3600_000);
  if (limited) return limited;
  const state = await getState();
  const checkinId = (await ctx.params).id;
  const checkin = state.checkins.find((c) => c.id === checkinId && c.userId === user.id);
  if (!checkin) return err("Check-in not found", 404);
  const goal = state.goals.find((g) => g.id === checkin.goalId && g.userId === user.id);
  if (!goal) return err("Goal not found", 404);
  const milestone = goal.milestones[checkin.milestoneIndex];
  if (!milestone) return err("Milestone not found", 404);
  if (checkin.mode === "practice" && !goal.demo) {
    return err("Practice results never pay out on a real goal. Nothing was marked passed.", 409);
  }
  if (milestone.status !== "pending-payout" && milestone.status !== "passed") {
    return err("This milestone has no passed check-in waiting for payout.", 409);
  }
  const payout = await attemptPayout(checkin, goal, user);
  await saveState();
  return json({
    checkinId: checkin.id,
    payoutState: payout.state,
    milestoneStatus: milestone.status,
    note: payout.note,
    shareMicro: milestone.shareMicro,
    legs: payout.legs,
    goal: decorateGoal(goal),
    mountain: mountainState(goal),
    onChain: {
      onChain: Boolean(payout.digest),
      digest: payout.digest,
      explorer: checkin.legs?.recordPassExplorer ?? null,
      pledgeId: goal.onChain.pledgeId ?? null,
      transcriptBlobId: checkin.transcriptBlobId ?? null,
    },
  }, payout.state === "pending-payout" ? 202 : 200);
}

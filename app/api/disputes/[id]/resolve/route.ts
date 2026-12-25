import { json, err, body } from "@/lib/http";
import { getState, saveState } from "@/lib/store";
import { checkReviewerAuth } from "@/lib/reviewer-auth";
import { disputeCopy } from "@/lib/disputes";
import { decorateGoal, mountainState, SUMMIT_BADGE } from "@/lib/lofi";
import {
  buildResolveDisputeTx,
  keypairFromEnv,
  signAndExecute,
} from "@/lib/chain";
export const dynamic = "force-dynamic";

/**
 * Human reviewer resolves a dispute. Admin-gated by REVIEWER_SECRET,
 * fails closed when unset. Uphold pays the milestone share on-chain
 * through resolve_dispute (ReviewerCap held by the server operator on
 * testnet); reject clears the hold. Local-only goals resolve locally
 * and say so.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = checkReviewerAuth(req);
  if (!auth.ok) return err(auth.error, auth.status);
  const b = await body(req);
  if (typeof b.upheld !== "boolean")
    return err("Send upheld true to pay the share, or false to let the result stand.");
  const upheld = b.upheld;
  const state = await getState();
  const disputeId = (await ctx.params).id;
  const dispute = state.disputes.find((d) => d.id === disputeId);
  if (!dispute) return err("Dispute not found", 404);
  if (dispute.status === "resolved-upheld" || dispute.status === "resolved-rejected")
    return json({ dispute, copy: disputeCopy(dispute), note: "Already resolved. Nothing changed." });
  const goal = state.goals.find((g) => g.id === dispute.goalId);
  if (!goal) return err("Goal not found", 404);
  const milestone = goal.milestones[dispute.milestoneIndex];
  if (!milestone) return err("Milestone not found", 404);

  let digest: string | null = null;
  let explorer: string | null = null;
  if (goal.onChain.pledgeId && dispute.onChain.onChain) {
    const kp = keypairFromEnv("VERIFIER_SECRET_KEY");
    if (!kp)
      return err("The reviewer account is not configured, so the on-chain hold cannot be resolved yet.", 503);
    try {
      const result = await signAndExecute(
        buildResolveDisputeTx(
          kp.toSuiAddress(),
          goal.onChain.pledgeId,
          dispute.milestoneIndex,
          upheld,
          goal.onChain.coinType,
        ),
        kp,
      );
      digest = result.digest;
      explorer = result.explorer;
    } catch (e) {
      return err(
        `Resolve did not go through on testnet: ${e instanceof Error ? e.message : "unknown error"}. The dispute stays open and settlement stays held.`,
        502,
      );
    }
  }

  dispute.status = upheld ? "resolved-upheld" : "resolved-rejected";
  dispute.resolvedAt = new Date().toISOString();
  dispute.resolutionNote = String(b.note || "").slice(0, 1000) || undefined;
  dispute.onChain = {
    ...dispute.onChain,
    resolveDigest: digest ?? undefined,
    resolveExplorer: explorer ?? undefined,
    note: digest
      ? `Resolved on testnet. Transaction ${digest}`
      : goal.onChain.pledgeId
        ? "Resolved here. The on-chain hold was never confirmed, so no on-chain resolve was needed."
        : "Resolved locally. This goal was not on-chain, so no test money moved.",
  };

  if (upheld && milestone.status !== "passed") {
    milestone.status = "passed";
    milestone.passedAt = new Date().toISOString();
    if (digest) milestone.payoutDigest = digest;
    goal.returnedMicro += milestone.shareMicro;
    const checkin = dispute.checkinId
      ? state.checkins.find((c) => c.id === dispute.checkinId)
      : undefined;
    if (checkin) {
      checkin.status = "passed";
      if (digest) checkin.recordPassDigest = digest;
    }
    if (goal.milestones.every((m) => m.status === "passed")) {
      goal.status = "completed";
      const user = state.users.find((u) => u.id === goal.userId);
      if (user && !user.badges.includes(SUMMIT_BADGE)) user.badges.push(SUMMIT_BADGE);
    }
  }

  await saveState();
  return json({
    dispute,
    copy: disputeCopy(dispute),
    goal: decorateGoal(goal),
    mountain: mountainState(goal),
    onChain: {
      onChain: Boolean(digest),
      digest,
      explorer,
      pledgeId: goal.onChain.pledgeId ?? null,
      note: dispute.onChain.note,
    },
  });
}

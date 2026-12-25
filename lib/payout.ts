import { recordPassLegs } from "./checkin-helpers";
import { SUMMIT_BADGE } from "./lofi";
import type { Checkin, Goal, User } from "./store";

export type PayoutLegsRunner = (checkin: Checkin, goal: Goal) => Promise<Record<string, string>>;

export interface PayoutResult {
  state: "passed" | "pending-payout" | "practice-only" | "passed-local";
  digest: string | null;
  note: string;
  legs: Record<string, string> | null;
}

const isRealPledge = (goal: Goal) => !goal.demo && Boolean(goal.onChain.pledgeId);

/**
 * A passed check-in is not a paid milestone until record_pass confirms.
 * With a pledge object, the milestone enters pending-payout first and
 * only becomes passed (and counted as returned) with a stored digest.
 * Practice mode can never pass or pend a real non-demo goal.
 */
export function beginPayout(checkin: Checkin, goal: Goal): PayoutResult | null {
  const milestone = goal.milestones[checkin.milestoneIndex];
  if (!milestone) throw new Error("Milestone not found");
  if (checkin.mode === "practice" && !goal.demo) {
    checkin.status = "practice-passed";
    // Milestone stays open. No passed, no pending-payout, no returned money.
    return {
      state: "practice-only",
      digest: null,
      note: "Practice result only. Lofi is not grading in practice mode, and no share was released or marked passed.",
      legs: { payout: "practice mode: no payout is triggered for a real goal" },
    };
  }
  if (milestone.status === "passed" && milestone.payoutDigest) {
    checkin.status = "passed";
    checkin.recordPassDigest = milestone.payoutDigest;
    return { state: "passed", digest: milestone.payoutDigest, note: "Share already confirmed on testnet.", legs: checkin.legs ?? null };
  }
  if (!goal.onChain.pledgeId && goal.demo && milestone.status === "passed") {
    checkin.status = "passed";
    return { state: "passed-local", digest: null, note: "Demo pass already recorded locally.", legs: checkin.legs ?? null };
  }
  if (!goal.onChain.pledgeId && goal.demo) {
    // Local demo only, labelled not on-chain by the legs. No pledge exists
    // to confirm against, so this never claims a chain payout.
    milestone.status = "passed";
    milestone.passedAt = new Date().toISOString();
    checkin.status = "passed";
    if (!milestone.payoutDigest) goal.returnedMicro += milestone.shareMicro;
    return { state: "passed-local", digest: null, note: "Demo pass recorded locally. No pledge object exists on testnet for this goal.", legs: null };
  }
  milestone.status = "pending-payout";
  milestone.payoutCheckinId = checkin.id;
  milestone.payoutPendingSince = milestone.payoutPendingSince ?? new Date().toISOString();
  checkin.status = "pending-payout";
  return null;
}

function confirmPayout(checkin: Checkin, goal: Goal, user: User | undefined, digest: string) {
  const milestone = goal.milestones[checkin.milestoneIndex];
  const firstConfirmation = milestone.status !== "passed";
  milestone.status = "passed";
  milestone.passedAt = milestone.passedAt ?? new Date().toISOString();
  milestone.payoutDigest = digest;
  milestone.payoutError = undefined;
  checkin.status = "passed";
  checkin.recordPassDigest = digest;
  checkin.payoutError = undefined;
  if (firstConfirmation) goal.returnedMicro += milestone.shareMicro;
  if (goal.milestones.every((m) => m.status === "passed")) {
    goal.status = "completed";
    if (user && !user.badges.includes(SUMMIT_BADGE)) user.badges.push(SUMMIT_BADGE);
    if (user && !user.badges.includes("Finished a pledge")) user.badges.push("Finished a pledge");
  }
}

/** Attempt or retry payout. Idempotent once a digest is stored. */
export async function attemptPayout(
  checkin: Checkin,
  goal: Goal,
  user?: User,
  runLegs: PayoutLegsRunner = recordPassLegs,
): Promise<PayoutResult> {
  const milestone = goal.milestones[checkin.milestoneIndex];
  if (!milestone) throw new Error("Milestone not found");
  if (checkin.mode === "practice" && !goal.demo) {
    return beginPayout(checkin, goal)!;
  }
  if (milestone.status === "passed" && (milestone.payoutDigest || checkin.recordPassDigest)) {
    const digest = milestone.payoutDigest || checkin.recordPassDigest!;
    confirmPayout(checkin, goal, user, digest);
    return { state: "passed", digest, note: "Share already confirmed on testnet. Retry changed nothing.", legs: checkin.legs ?? null };
  }
  const begun = beginPayout(checkin, goal);
  if (begun && begun.state !== "passed-local") return begun;
  if (begun?.state === "passed-local") {
    checkin.legs = await runLegs(checkin, goal).catch(() => begun.legs ?? {});
    return { ...begun, legs: checkin.legs };
  }

  milestone.payoutAttempts = (milestone.payoutAttempts ?? 0) + 1;
  checkin.payoutAttempts = (checkin.payoutAttempts ?? 0) + 1;
  let legs: Record<string, string>;
  try {
    legs = await runLegs(checkin, goal);
  } catch (e) {
    legs = { onChain: "false", recordPass: `pending payout: ${e instanceof Error ? e.message : "unknown error"}` };
  }
  checkin.legs = legs;
  const digest = checkin.recordPassDigest || legs.recordPassDigest || null;
  if (digest && legs.onChain === "true") {
    confirmPayout(checkin, goal, user, digest);
    return { state: "passed", digest, note: "Lofi moved up one camp. Your share is confirmed back on testnet.", legs };
  }
  // Failure leaves the earned pass saved as pending-payout, never passed,
  // never counted as returned, and retryable without a new check-in.
  milestone.status = "pending-payout";
  checkin.status = "pending-payout";
  const error = legs.recordPass || "record_pass did not confirm";
  milestone.payoutError = error;
  checkin.payoutError = error;
  return {
    state: "pending-payout",
    digest: null,
    note: isRealPledge(goal) || goal.onChain.pledgeId
      ? "You passed the check-in. Payout is pending confirmation, so the share is not counted as returned yet. Retry payout, do not redo the check-in."
      : "You passed the check-in. Payout is pending until a verified pledge is attached, then retry payout.",
    legs,
  };
}

export const hasPendingPayout = (goal: Goal) =>
  goal.milestones.some((m) => m.status === "pending-payout");

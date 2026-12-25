import { disputeWindowOpen } from "./grace";
import type { Dispute, Goal, State } from "./store";

export const openDisputeFor = (state: State, goalId: string, milestoneIndex: number) =>
  state.disputes.find(
    (d) =>
      d.goalId === goalId &&
      d.milestoneIndex === milestoneIndex &&
      (d.status === "open" || d.status === "under-review"),
  );

export const hasOpenDispute = (state: State, goalId: string) =>
  state.disputes.some(
    (d) => d.goalId === goalId && (d.status === "open" || d.status === "under-review"),
  );

/** Pure validation for opening a dispute. Returns an error or null. */
export function disputeOpenError(
  state: State,
  goal: Goal,
  milestoneIndex: number,
  now = Date.now(),
): { error: string; status: number } | null {
  const milestone = goal.milestones[milestoneIndex];
  if (!milestone) return { error: "Milestone not found", status: 404 };
  if (goal.status === "settled" || goal.status === "cancelled")
    return { error: "This goal is already finished, so there is nothing to dispute.", status: 409 };
  if (milestone.status === "passed")
    return { error: "This milestone already passed and paid out, so there is nothing to dispute.", status: 409 };
  if (milestone.status === "pending-payout")
    return {
      error:
        "You passed this check-in and payout is pending confirmation. Retry payout instead of disputing; the share is already earned.",
      status: 409,
    };
  if (!disputeWindowOpen(goal, now))
    return {
      error:
        "The 48-hour grace period after the final deadline has ended, so the dispute window is closed.",
      status: 409,
    };
  if (openDisputeFor(state, goal.id, milestoneIndex))
    return { error: "A dispute is already open for this milestone. Lofi is holding settlement while a person reviews it.", status: 409 };
  return null;
}

export function disputeCopy(dispute: Dispute) {
  const base = {
    from: "Lofi the Yeti",
    disputeId: dispute.id,
    status: dispute.status,
  };
  switch (dispute.status) {
    case "open":
    case "under-review":
      return {
        ...base,
        title: "Lofi is holding your place",
        message:
          "Your dispute is in. Settlement is held while a person reviews the check-in. Nothing moves to charity until the review is done.",
      };
    case "resolved-upheld":
      return {
        ...base,
        title: "The review went your way",
        message: "The reviewer upheld your dispute, so that milestone share is yours. Lofi moves up a camp with you.",
      };
    default:
      return {
        ...base,
        title: "The review is done",
        message:
          "The reviewer checked the check-in and the result stands. No shame in it; the next camp is still there when you are ready.",
      };
  }
}

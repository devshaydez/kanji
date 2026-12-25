import type { Goal } from "./store";

/**
 * Fair-payout grace, mirrored on-chain in kanji::pledge (GRACE_MS).
 * Settlement cannot run until 48 hours after the final deadline, and
 * an open dispute holds it beyond that. The contract enforces both;
 * these helpers keep the API and cron from even attempting early.
 */
export const GRACE_MS = 172_800_000; // 48h

export const graceEndsAt = (goal: Goal) =>
  new Date(Date.parse(goal.finalDeadline) + GRACE_MS).toISOString();

export const settleOpensAt = graceEndsAt;

export const inGrace = (goal: Goal, now = Date.now()) =>
  now > Date.parse(goal.finalDeadline) && now <= Date.parse(goal.finalDeadline) + GRACE_MS;

export const disputeWindowOpen = (goal: Goal, now = Date.now()) =>
  now <= Date.parse(goal.finalDeadline) + GRACE_MS;

export const settleTimeReached = (goal: Goal, now = Date.now()) =>
  now > Date.parse(goal.finalDeadline) + GRACE_MS;

export function graceState(goal: Goal, now = Date.now()) {
  const finalMs = Date.parse(goal.finalDeadline);
  const graceEndMs = finalMs + GRACE_MS;
  return {
    finalDeadline: goal.finalDeadline,
    graceEndsAt: new Date(graceEndMs).toISOString(),
    settleOpensAt: new Date(graceEndMs).toISOString(),
    inGrace: now > finalMs && now <= graceEndMs,
    disputeWindowOpen: now <= graceEndMs,
    settleTimeReached: now > graceEndMs,
    graceHours: 48,
    note:
      now <= finalMs
        ? "After the final deadline there is a 48-hour grace period to dispute a result before anything settles to charity."
        : now <= graceEndMs
          ? "Lofi is holding settlement during the 48-hour grace period. Dispute a result now if it looks wrong; a person reviews it."
          : "The grace period has ended. Settlement can run unless a dispute is still open.",
  };
}

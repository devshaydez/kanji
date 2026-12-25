import type { Club, Goal, State } from "./store";

/** Yeti Expeditions: small groups, same book, own pledges, vouches. */
export const EXPEDITION_CAP = 8;

export const expeditionOf = (state: State, id: string) =>
  state.clubs.find((c) => c.id === id);

export function expeditionJoinError(club: Club, userId: string): string | null {
  if (club.members.includes(userId)) return null; // idempotent rejoin
  const cap = club.cap ?? EXPEDITION_CAP;
  if (club.members.length >= cap)
    return `This Yeti expedition is full at ${cap} readers. Start another expedition for the same book.`;
  return null;
}

/**
 * A vouch is a support signal only. It never passes a milestone,
 * replaces the AI check, or moves money; payout state is untouched.
 */
export function vouchError(
  state: State,
  input: {
    expeditionId: string;
    fromUserId: string;
    goal: Goal;
    milestoneIndex: number;
  },
): { error: string; status: number } | null {
  const club = expeditionOf(state, input.expeditionId);
  if (!club) return { error: "Expedition not found", status: 404 };
  if (!club.members.includes(input.fromUserId))
    return { error: "Only expedition members can vouch. Join the expedition first.", status: 403 };
  if (!club.members.includes(input.goal.userId))
    return { error: "That reader is not in this expedition.", status: 403 };
  if (input.fromUserId === input.goal.userId)
    return { error: "You cannot vouch for yourself. A vouch comes from a fellow climber.", status: 400 };
  if (club.bookId !== input.goal.bookId)
    return { error: "That goal is for a different book than this expedition.", status: 400 };
  if (!input.goal.milestones[input.milestoneIndex])
    return { error: "Milestone not found", status: 404 };
  const duplicate = state.vouches.some(
    (v) =>
      v.expeditionId === input.expeditionId &&
      v.fromUserId === input.fromUserId &&
      v.goalId === input.goal.id &&
      v.milestoneIndex === input.milestoneIndex,
  );
  if (duplicate)
    return { error: "You already vouched for this milestone. One vouch per climber per camp.", status: 409 };
  return null;
}

export const vouchesFor = (state: State, goalId: string, milestoneIndex?: number) =>
  state.vouches.filter(
    (v) => v.goalId === goalId && (milestoneIndex === undefined || v.milestoneIndex === milestoneIndex),
  );

export const VOUCH_NOTE =
  "A vouch is support from a fellow climber. It backs the AI check-in, it does not replace it, pass the milestone, or move any money.";

import { charityAddress, charityIsPlaceholder } from "./config";
import type { Goal } from "./store";
import { graceState } from "./grace";

/** Product copy and progress model. No Lofi artwork is used anywhere. */
export const TAGLINE = "Bet on yourself. Rebuild your reading habit with the Yeti.";
export const SUMMIT_BADGE = "Summit badge";
export const EXPEDITION_KIND = "Yeti expedition";

export interface MountainState {
  companion: "Lofi the Yeti";
  campsReached: number;
  totalCamps: number;
  heightPercent: number;
  stage: "base-camp" | "climbing" | "summit";
  label: string;
  pendingPayoutCamps: number;
  summitBadge: string;
  summitReached: boolean;
}

/** Each confirmed milestone moves Lofi one camp up. Pending payout does not. */
export function mountainState(goal: Goal): MountainState {
  const totalCamps = goal.milestones.length;
  const campsReached = goal.milestones.filter((m) => m.status === "passed").length;
  const pendingPayoutCamps = goal.milestones.filter((m) => m.status === "pending-payout").length;
  const summitReached = totalCamps > 0 && campsReached === totalCamps;
  return {
    companion: "Lofi the Yeti",
    campsReached,
    totalCamps,
    heightPercent: totalCamps ? Math.round((campsReached / totalCamps) * 100) : 0,
    stage: summitReached ? "summit" : campsReached ? "climbing" : "base-camp",
    label: summitReached
      ? "Lofi reached the summit with you."
      : campsReached
        ? `Lofi is at camp ${campsReached} of ${totalCamps}.`
        : "Lofi is waiting at base camp.",
    pendingPayoutCamps,
    summitBadge: SUMMIT_BADGE,
    summitReached,
  };
}

export interface PledgeDisclosure {
  showBeforePledge: true;
  testMoneyIsFake: true;
  unfinishedSharesGoTo: "Lofi Foundation";
  charityAddress: string;
  charityIsPlaceholder: boolean;
  noLofiToken: true;
  text: string;
}

/** Shown clearly before pledging. Placeholder is never called the real address. */
export function pledgeDisclosure(): PledgeDisclosure {
  const placeholder = charityIsPlaceholder();
  return {
    showBeforePledge: true,
    testMoneyIsFake: true,
    unfinishedSharesGoTo: "Lofi Foundation",
    charityAddress: charityAddress(),
    charityIsPlaceholder: placeholder,
    noLofiToken: true,
    text: placeholder
      ? "Before you pledge: test money is fake. Shares for milestones you do not pass go to the Lofi Foundation after the final deadline and a 48-hour grace period to dispute a result. The receiving address is a labelled placeholder until the Lofi team confirms the real address. There is no LOFI token in this version."
      : "Before you pledge: test money is fake. Shares for milestones you do not pass go to the Lofi Foundation after the final deadline and a 48-hour grace period to dispute a result. There is no LOFI token in this version.",
  };
}

export function decorateGoal(goal: Goal) {
  return {
    ...goal,
    mountain: mountainState(goal),
    disclosure: pledgeDisclosure(),
    pendingPayoutMicro: goal.milestones
      .filter((m) => m.status === "pending-payout")
      .reduce((sum, m) => sum + m.shareMicro, 0),
    grace: graceState(goal),
  };
}

export function reminderCopy(input: { bookTitle: string; overdue: boolean; pendingPayout?: boolean }) {
  if (input.pendingPayout) {
    return {
      from: "Lofi the Yeti",
      title: "Your camp is earned",
      message: `Lofi is holding your place on ${input.bookTitle} while your passed share is confirmed. No need to redo the check-in.`,
    };
  }
  if (input.overdue) {
    return {
      from: "Lofi the Yeti",
      title: "Lofi's waiting at camp",
      message: `Lofi's waiting at camp. Pick ${input.bookTitle} back up when you are ready, one page is enough to restart the climb.`,
    };
  }
  return {
    from: "Lofi the Yeti",
    title: "Next camp is close",
    message: `Lofi has the kettle on at camp. A short read of ${input.bookTitle} keeps the climb moving.`,
  };
}

export const expeditionName = (name: string) =>
  /yeti expedition/i.test(name) ? name : `${name} Yeti expedition`;

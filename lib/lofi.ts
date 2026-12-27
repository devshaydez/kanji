import { charityAddress, charityIsPlaceholder } from "./config";
import type { Goal } from "./store";
import { graceState } from "./grace";
import { campName, lofiLine } from "./personality";

/** Product copy and progress model. No Lofi artwork is used anywhere. */
export const TAGLINE = "Bet on yourself. Rebuild your reading habit with the Yeti.";
export const SUMMIT_BADGE = "Summit badge";
export const EXPEDITION_KIND = "Yeti expedition";

export interface MountainState {
  companion: "Lofi the Yeti";
  campsReached: number;
  totalCamps: number;
  heightPercent: number;
  /** Continuous trail position: passed camps plus counted pages in the current camp. */
  trailPercent: number;
  pagesCounted: number;
  totalPages: number;
  currentMilestoneIndex: number | null;
  currentCampPagesCounted: number;
  currentCampPages: number;
  stage: "base-camp" | "climbing" | "summit";
  label: string;
  pendingPayoutCamps: number;
  summitBadge: string;
  summitReached: boolean;
  campName: string;
  lofiLine: string;
}

/** Each confirmed milestone moves Lofi one camp up. Pending payout does not. */
export function mountainState(goal: Goal): MountainState {
  const totalCamps = goal.milestones.length;
  const campsReached = goal.milestones.filter((m) => m.status === "passed").length;
  const pendingPayoutCamps = goal.milestones.filter((m) => m.status === "pending-payout").length;
  const summitReached = totalCamps > 0 && campsReached === totalCamps;
  const counted = new Set((goal.pagesRead ?? []).filter((page) => page >= 1 && page <= goal.totalPages));
  const current = goal.milestones.find((m) => m.status !== "passed") ?? null;
  const currentCampPages = current ? Math.max(1, current.endPage - current.startPage + 1) : 0;
  const currentCampPagesCounted = current
    ? [...counted].filter((page) => page >= current.startPage && page <= current.endPage).length
    : 0;
  // Walk between camps as pages count. He reaches the next camp only
  // when its check-in passes, so an unpassed camp caps just short of it.
  const withinCamp = current ? Math.min(0.98, currentCampPagesCounted / currentCampPages) : 0;
  const trailPercent = summitReached
    ? 100
    : totalCamps
      ? Math.round(((campsReached + withinCamp) / totalCamps) * 1000) / 10
      : 0;
  return {
    companion: "Lofi the Yeti",
    campsReached,
    totalCamps,
    heightPercent: totalCamps ? Math.round((campsReached / totalCamps) * 100) : 0,
    trailPercent,
    pagesCounted: counted.size,
    totalPages: goal.totalPages,
    currentMilestoneIndex: current?.index ?? null,
    currentCampPagesCounted,
    currentCampPages,
    stage: summitReached ? "summit" : campsReached ? "climbing" : "base-camp",
    label: summitReached
      ? "Lofi reached the summit with you."
      : currentCampPagesCounted
        ? `Lofi is walking to camp ${campsReached + 1} of ${totalCamps}, ${currentCampPagesCounted} of ${currentCampPages} pages counted.`
        : campsReached
          ? `Lofi is at camp ${campsReached} of ${totalCamps}.`
          : "Lofi is waiting at base camp.",
    pendingPayoutCamps,
    summitBadge: SUMMIT_BADGE,
    summitReached,
    campName: campName(campsReached, totalCamps),
    lofiLine: lofiLine(
      summitReached ? "summit" : pendingPayoutCamps ? "pending-payout" : campsReached ? "pass" : "onboarding",
      goal.userId,
      goal.bookTitle,
    ),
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

export function reminderCopy(input: { bookTitle: string; overdue: boolean; pendingPayout?: boolean; seed?: string }) {
  if (input.pendingPayout) {
    return {
      from: "Lofi the Yeti",
      title: "Your camp is earned",
      message: lofiLine("pending-payout", input.seed ?? input.bookTitle, input.bookTitle),
    };
  }
  if (input.overdue) {
    return {
      from: "Lofi the Yeti",
      title: "Lofi's waiting at camp",
      message: lofiLine("missed-day", input.seed ?? input.bookTitle, input.bookTitle),
    };
  }
  return {
    from: "Lofi the Yeti",
    title: "Next camp is close",
    message: lofiLine("reminder", input.seed ?? input.bookTitle, input.bookTitle),
  };
}

export const expeditionName = (name: string) =>
  /yeti expedition/i.test(name) ? name : `${name} Yeti expedition`;

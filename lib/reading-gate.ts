import type { Goal, Milestone } from "./store";

/** Pages in a milestone range that have not been counted as read yet. */
export function missingMilestonePages(goal: Goal, milestone: Milestone): number[] {
  const read = new Set(goal.pagesRead);
  const missing: number[] = [];
  for (let p = milestone.startPage; p <= milestone.endPage; p++) {
    if (!read.has(p)) missing.push(p);
  }
  return missing;
}

export interface ReadingGateResult {
  ok: boolean;
  missingPages: number[];
  skimmedPages: number[];
  message: string;
}

/**
 * A check-in unlocks only when every page in the milestone was counted
 * as read by the server timer. Skimmed pages are named so the reader
 * knows exactly what to reread.
 */
export function readingGate(goal: Goal, milestone: Milestone): ReadingGateResult {
  const missingPages = missingMilestonePages(goal, milestone);
  const skimmedPages = missingPages.filter((p) => goal.skimmedPages.includes(p));
  if (!missingPages.length) {
    return { ok: true, missingPages, skimmedPages, message: "Every page in this milestone was counted as read." };
  }
  const list = missingPages.join(", ");
  const skim = skimmedPages.length
    ? ` Pages ${skimmedPages.join(", ")} were skimmed and need rereading.`
    : "";
  return {
    ok: false,
    missingPages,
    skimmedPages,
    message: `Read this part first. Pages ${list} have not been counted as read yet.${skim}`,
  };
}

import { campUs, uToPercent } from "./climb";
import { trailPoint } from "./trail";

/**
 * Mountain checkpoints follow the goal, they are not fixed at four.
 * A checkpoint lands roughly every three reading sessions or every
 * week of the climb, whichever gives more camps. A bigger pledge is
 * split into one more, smaller share and a smaller pledge into one
 * fewer, so the count moves when pace, reading days, end date or
 * pledge changes. The reader can still step the count up or down.
 */
export function suggestedCheckpointCount(opts: {
  pages: number;
  perSession: number;
  readingDaysPerWeek?: number;
  durationDays?: number;
  pledgeDollars?: number;
}): number {
  const pages = Math.max(1, Math.round(opts.pages) || 1);
  const perSession = Math.max(1, opts.perSession || 15);
  const sessions = Math.ceil(pages / perSession);
  const daysPerWeek = Math.min(7, Math.max(1, opts.readingDaysPerWeek || 3));
  const durationDays = opts.durationDays && opts.durationDays > 0
    ? opts.durationDays
    : Math.ceil((sessions / daysPerWeek) * 7);
  const bySessions = sessions / 3;
  const finishWeeks = sessions / daysPerWeek;
  const durationWeeks = durationDays / 7;
  const pledgeShift = (opts.pledgeDollars ?? 10) >= 20 ? 1 : (opts.pledgeDollars ?? 10) <= 5 ? -1 : 0;
  const wanted = Math.round((bySessions + finishWeeks + durationWeeks) / 3) + pledgeShift;
  return Math.max(Math.min(2, pages), Math.min(10, pages, wanted));
}

export const clampCheckpointCount = (count: number, pages: number) =>
  Math.max(Math.min(2, Math.max(1, pages)), Math.min(10, Math.max(1, pages), Math.round(count) || 2));

/** Trail percent where each checkpoint sits along PATH, summit last at 100.
 * Four milestones sit beside the lanterns; other counts space along PATH. */
export const checkpointPercents = (count: number): number[] =>
  campUs(count).slice(1).map(uToPercent);

export interface CheckpointSpot {
  x: number;
  y: number;
  /** "l" puts the label on the left of the marker. */
  side: "" | "l";
  /** Dense mountains use one-line labels so camps never overlap. */
  compact: boolean;
}

/**
 * Marker and label placement for any checkpoint count. Labels lean
 * away from the nearest edge and alternate in the middle, and past
 * six checkpoints they shrink to one line.
 */
export function checkpointSpots(count: number): CheckpointSpot[] {
  const compact = count > 6;
  let previous: "" | "l" | null = null;
  return checkpointPercents(count).map((percent, i) => {
    const [x, y] = trailPoint(percent);
    // Dense labels are short enough to alternate strictly. Full
    // labels lean away from the nearest edge, alternating between.
    const alternate: "" | "l" = previous === null ? (x >= 52 ? "l" : "") : previous === "l" ? "" : "l";
    const side: "" | "l" = compact ? alternate : x >= 49 ? "l" : x <= 44 ? "" : alternate;
    previous = side;
    return { x, y, side, compact };
  });
}

export interface WatchStop {
  percent: number;
  /** Checkpoint index rested at, or null for the final live position. */
  checkpoint: number | null;
}

/**
 * Watch-the-climb itinerary: walk to each checkpoint up to the final
 * position, rest there, then walk on. The last stop is the summit in
 * preview, or Lofi's current live place on a real goal.
 */
export function watchStops(count: number, finalPercent: number): WatchStop[] {
  const final = Math.min(100, Math.max(0, finalPercent));
  const stops: WatchStop[] = checkpointPercents(count)
    .map((percent, checkpoint) => ({ percent, checkpoint }))
    .filter((s) => s.percent <= final + 0.01);
  if (!stops.length || Math.abs(stops[stops.length - 1].percent - final) > 0.01) {
    stops.push({ percent: final, checkpoint: null });
  }
  return stops;
}

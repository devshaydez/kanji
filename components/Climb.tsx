"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { mountain } from "@/frontend/data";
import { dueDates, fmt } from "@/frontend/format";
import { clampPercent, fullTrailPath, trailPath, trailPoint } from "@/frontend/trail";
import { checkpointSpots, watchStops } from "@/frontend/checkpoints";
import YetiWalk from "./YetiWalk";
import SnowWind from "./SnowWind";

export interface ClimbMilestone {
  startPage?: number;
  endPage: number;
  deadline: string;
  status?: string;
}

/**
 * The supplied mountain with Lofi walking the trail flipbook-style.
 * Checkpoints come from the goal itself, so their count, positions,
 * pages and dates move when the goal changes. His position is the
 * live trailPercent from the API. Watch Yeti climb walks checkpoint
 * to checkpoint, resting and highlighting each camp before moving on.
 */
export default function Climb({
  pages,
  end,
  from,
  milestones,
  heightPercent,
  trailPercent,
  pagesCounted,
  totalPages,
  animateFromPercent,
  preview = false,
  statusLine,
}: {
  pages: number;
  end: string;
  from?: number;
  milestones?: ClimbMilestone[];
  heightPercent?: number;
  trailPercent?: number;
  pagesCounted?: number;
  totalPages?: number;
  animateFromPercent?: number;
  preview?: boolean;
  statusLine?: string;
}) {
  const live = clampPercent(trailPercent ?? heightPercent ?? 0);
  const [display, setDisplay] = useState(() => clampPercent(animateFromPercent ?? live));
  const displayRef = useRef(display);
  const [watching, setWatching] = useState(false);
  const [walking, setWalking] = useState(false);
  const [resting, setResting] = useState<number | null>(null);
  const runRef = useRef(0);

  const camps = useMemo(() => {
    if (milestones?.length) {
      return milestones.map((m, i) => ({
        page: m.endPage,
        startPage: m.startPage,
        due: new Date(m.deadline),
        status: m.status,
        name: i === milestones.length - 1 ? "Summit" : `Camp ${i + 1}`,
      }));
    }
    const count = Math.max(1, Math.min(10, pages || 4));
    return dueDates(end, from).slice(0, count).map((due, i) => ({
      page: Math.floor((pages * (i + 1)) / count),
      startPage: Math.floor((pages * i) / count) + 1,
      due,
      status: undefined as string | undefined,
      name: i === count - 1 ? "Summit" : `Camp ${i + 1}`,
    }));
  }, [milestones, pages, end, from]);

  const spots = useMemo(() => checkpointSpots(camps.length), [camps.length]);
  const campsReached = camps.filter((c) => c.status === "passed").length;

  const setAt = (value: number) => {
    displayRef.current = value;
    setDisplay(value);
  };

  /** One eased walk leg. Resolves false if a newer run took over. */
  const walkLeg = (run: number, to: number) =>
    new Promise<boolean>((resolve) => {
      const fromValue = displayRef.current;
      const distance = Math.abs(to - fromValue);
      if (distance < 0.15) { setAt(to); resolve(runRef.current === run); return; }
      setWalking(true);
      const duration = Math.min(2400, Math.max(650, distance * 58));
      const start = performance.now();
      const tick = () => {
        if (runRef.current !== run) { clearInterval(id); resolve(false); return; }
        const t = Math.min(1, (performance.now() - start) / duration);
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        setAt(fromValue + (to - fromValue) * eased);
        if (t >= 1) { clearInterval(id); setWalking(false); resolve(true); }
      };
      const id = setInterval(tick, 16);
      tick();
    });

  const rest = (run: number, ms: number) =>
    new Promise<boolean>((resolve) => {
      setWalking(false);
      setTimeout(() => resolve(runRef.current === run), ms);
    });

  // Plain position changes (a pass landing, live progress) tween once.
  useEffect(() => {
    if (watching) return;
    const run = ++runRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { setAt(live); setWalking(false); return; }
    void walkLeg(run, live);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, watching]);

  useEffect(() => () => { runRef.current++; }, []);

  const watch = async () => {
    if (watching) {
      runRef.current++;
      setWatching(false);
      setWalking(false);
      setResting(null);
      setAt(preview ? 0 : live);
      return;
    }
    const run = ++runRef.current;
    const final = preview ? 100 : live;
    setWatching(true);
    setResting(null);
    setAt(0);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setAt(final);
      const stops = watchStops(camps.length, final);
      setResting(stops[stops.length - 1]?.checkpoint ?? null);
      return;
    }
    // Checkpoint to checkpoint: walk, stop, rest at the camp, walk on.
    for (const stop of watchStops(camps.length, final)) {
      setResting(null);
      if (!(await walkLeg(run, stop.percent))) return;
      if (stop.checkpoint !== null) {
        setResting(stop.checkpoint);
        if (!(await rest(run, 700))) return;
      }
    }
    setWalking(false);
  };

  const [x, y] = trailPoint(display);
  const footprints: [number, number][] = [];
  for (let p = 4; p < display; p += 6) footprints.push(trailPoint(p));
  const restingCamp = resting !== null ? camps[resting] : null;
  const defaultStatus = preview
    ? `${camps.length} checkpoints across ${pages} pages. Lofi starts at base camp when you lock the pledge.`
    : pagesCounted !== undefined && totalPages
      ? `${pagesCounted} of ${totalPages} pages counted, camp ${campsReached} of ${camps.length} reached, ${Math.round(live)}% of the trail walked.`
      : `Camp ${campsReached} of ${camps.length} reached, ${Math.round(live)}% of the trail walked.`;
  const shownStatus = watching && restingCamp
    ? `Resting at ${restingCamp.name} · Page ${restingCamp.page} · ${fmt(restingCamp.due)}`
    : statusLine ?? defaultStatus;

  return (
    <>
      <div className={`mount ${camps.length > 6 ? "dense" : ""}`}>
        <img src={mountain} alt="A mountain trail with lantern camps, the last on the summit" />
        <svg className="trail-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline className="route-base" points={fullTrailPath()} vectorEffect="non-scaling-stroke" />
          {display > 0.2 && <polyline className="route-walked" points={trailPath(display)} vectorEffect="non-scaling-stroke" />}
          {footprints.map(([fx, fy], i) => (
            <ellipse key={i} className="footprint" cx={fx} cy={fy} rx="0.55" ry="0.32" transform={`rotate(-24 ${fx} ${fy})`} />
          ))}
        </svg>
        <SnowWind stronger={walking} />
        <div className="climber" style={{ left: `${x}%`, top: `${y}%` }}>
          <YetiWalk walking={walking} label="Lofi the Yeti walking the trail with his book" />
        </div>
        {camps.map((c, i) => {
          const spot = spots[i];
          const done = c.status === "passed";
          const next = !done && i === campsReached;
          const isResting = resting === i;
          const detail = c.startPage && c.startPage > 1 ? `Pages ${c.startPage} to ${c.page}` : `Page ${c.page}`;
          return (
            <div
              key={i}
              className={`camp ${spot.side} ${spot.compact && !isResting ? "compact" : ""} ${done ? "done" : ""} ${next ? "next" : ""} ${isResting ? "resting" : ""}`}
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
            >
              <i>{done ? "✓" : i + 1}</i>
              <span>
                <b>{c.name}</b>
                {spot.compact && !isResting
                  ? `p. ${c.page}`
                  : `${detail} · ${fmt(c.due)}${c.status === "pending-payout" ? " · payout on its way" : ""}`}
              </span>
            </div>
          );
        })}
      </div>
      <p className="climb-status" aria-live="polite">{shownStatus}</p>
      <div className="acts walkbar">
        <button type="button" onClick={() => void watch()}>
          {watching ? (preview ? "Back to base camp" : "Back to Lofi's place") : "▶ Watch Yeti climb"}
        </button>
      </div>
    </>
  );
}

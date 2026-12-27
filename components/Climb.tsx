"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { mountain } from "@/frontend/data";
import { dueDates, fmt } from "@/frontend/format";
import { clampPercent, fullTrailPath, trailPath, trailPoint } from "@/frontend/trail";
import LofiYeti from "./LofiYeti";
import SnowWind from "./SnowWind";

const spots = [[38, 74.2, ""], [65.2, 50, "l"], [46.4, 32.4, ""], [58, 19.1, "l"]] as const;

export interface ClimbMilestone {
  startPage?: number;
  endPage: number;
  deadline: string;
  status?: string;
}

/**
 * The supplied mountain with Lofi as an animated character walking the
 * trail. His position is the live trailPercent from the API: passed
 * camps plus counted pages inside the current camp. Goal setup passes
 * preview camps built from the reader's own pages, pace and dates.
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
  const [watchTarget, setWatchTarget] = useState<number | null>(null);
  const [walking, setWalking] = useState(false);
  const frame = useRef<number | null>(null);
  const target = watchTarget ?? live;

  useEffect(() => {
    displayRef.current = display;
  }, [display]);

  useEffect(() => {
    if (frame.current) cancelAnimationFrame(frame.current);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fromValue = displayRef.current;
    if (reduced || Math.abs(target - fromValue) < 0.15) {
      setDisplay(target);
      setWalking(false);
      return;
    }
    setWalking(true);
    let start: number | null = null;
    const duration = Math.min(6500, Math.max(1100, Math.abs(target - fromValue) * 65));
    const tick = (now: number) => {
      if (start === null) start = now;
      const t = Math.min(1, (now - start) / duration);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setDisplay(fromValue + (target - fromValue) * eased);
      if (t < 1) frame.current = requestAnimationFrame(tick);
      else setWalking(false);
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, [target]);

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
    const count = Math.max(1, Math.min(4, pages || 4));
    return dueDates(end, from).slice(0, count).map((due, i) => ({
      page: Math.floor((pages * (i + 1)) / count),
      startPage: Math.floor((pages * i) / count) + 1,
      due,
      status: undefined as string | undefined,
      name: i === count - 1 ? "Summit" : `Camp ${i + 1}`,
    }));
  }, [milestones, pages, end, from]);

  const campsReached = camps.filter((c) => c.status === "passed").length;
  const [x, y] = trailPoint(display);
  const footprints: [number, number][] = [];
  for (let p = 4; p < display; p += 6) footprints.push(trailPoint(p));
  const watching = watchTarget !== null;
  const watch = () => {
    if (watching) {
      setWatchTarget(null);
      return;
    }
    setDisplay(0);
    displayRef.current = 0;
    setWatchTarget(preview ? 100 : live);
  };
  const defaultStatus = preview
    ? `${camps.length} camps across ${pages} pages. Lofi starts at base camp when you lock the pledge.`
    : pagesCounted !== undefined && totalPages
      ? `${pagesCounted} of ${totalPages} pages counted, camp ${campsReached} of ${camps.length} reached, ${Math.round(live)}% of the trail walked.`
      : `Camp ${campsReached} of ${camps.length} reached, ${Math.round(live)}% of the trail walked.`;

  return (
    <>
      <div className="mount">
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
          <LofiYeti walking={walking} celebrating={display >= 99.5} label="Lofi the Yeti walking the trail with his book" />
        </div>
        {camps.map((c, i) => {
          const fallback = trailPoint(((i + 1) / camps.length) * 100);
          const spot: readonly [number, number, string] = camps.length === 4
            ? spots[i]
            : [fallback[0], fallback[1], i % 2 ? "l" : ""];
          const done = c.status === "passed";
          const next = !done && i === campsReached;
          return (
            <div key={i} className={`camp ${spot[2]} ${done ? "done" : ""} ${next ? "next" : ""}`} style={{ left: `${spot[0]}%`, top: `${spot[1]}%` }}>
              <i>{done ? "✓" : i + 1}</i>
              <span>
                <b>{c.name}</b>
                {c.startPage && c.startPage > 1 ? `Pages ${c.startPage} to ${c.page}` : `Page ${c.page}`} · {fmt(c.due)}
                {c.status === "pending-payout" ? " · payout on its way" : ""}
              </span>
            </div>
          );
        })}
      </div>
      <p className="climb-status" aria-live="polite">{statusLine ?? defaultStatus}</p>
      <div className="acts walkbar">
        <button type="button" onClick={watch}>
          {watching ? (preview ? "Back to base camp" : "Back to Lofi's place") : "▶ Watch Yeti climb"}
        </button>
      </div>
    </>
  );
}

"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { mountain } from "@/frontend/data";
import { dueDates, fmt } from "@/frontend/format";
import { clampPercent } from "@/frontend/trail";
import { checkpointSpots } from "@/frontend/checkpoints";
import {
  CLIMB_H, CLIMB_W, LANTERNS, SHEET, U, campUs, leg, percentToU, pointAt, scaleAt,
} from "@/frontend/climb";

export interface ClimbMilestone {
  startPage?: number;
  endPage: number;
  deadline: string;
  status?: string;
}

const SHEET_SRC = "/assets/yeti-walk-sheet.webp";

/**
 * Shay's final climb, native canvas port of yeti-climb-final.html:
 * 45-frame walk sheet on the traced lantern PATH. On load he stands
 * at the reader's current camp (showCamp), a passed milestone walks
 * him to the next camp (climbTo), resting at each camp on the way.
 * No demo loop in the app. Milestone counts other than four space
 * their camps proportionally along the same PATH.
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
  autoReplay = false,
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
  autoReplay?: boolean;
  statusLine?: string;
}) {
  const live = clampPercent(trailPercent ?? heightPercent ?? 0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef({ u: percentToU(animateFromPercent ?? live), frame: SHEET.rest });
  const dirRef = useRef(1);
  const runRef = useRef(0);
  const [watching, setWatching] = useState(false);
  const [replayed, setReplayed] = useState(false);
  const [resting, setResting] = useState<number | null>(null);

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
  const campDistances = useMemo(() => campUs(camps.length), [camps.length]);

  // Canvas render loop: mountain, lantern glow, footprints, shadow,
  // sprite frame, snow. Reduced motion draws one static frame.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mountainImg = new Image();
    mountainImg.src = mountain;
    const sheetImg = new Image();
    sheetImg.src = SHEET_SRC;
    let raf = 0;
    let stopped = false;
    const draw = (now: number) => {
      if (stopped) return;
      const t = reduced ? 0 : now / 1000;
      const s = sceneRef.current;
      const [x, y] = pointAt(s.u);
      const sc = scaleAt(y);
      const h = 182 * sc;
      const k = h / SHEET.h;
      const dx = pointAt(s.u + 60)[0] - pointAt(s.u - 60)[0];
      if (Math.abs(dx) > 14) dirRef.current = Math.sign(dx);
      if (mountainImg.complete && mountainImg.naturalWidth)
        g.drawImage(mountainImg, 0, 0, CLIMB_W, CLIMB_H);
      for (let n = 0; n < LANTERNS.length; n++) {
        const [lx, ly, i] = LANTERNS[n];
        const on = s.u >= U[i] - 1;
        const r = (on ? 95 : 55) + Math.sin(t * 9 + n * 2) * 5;
        const gr = g.createRadialGradient(lx, ly, 4, lx, ly, r);
        gr.addColorStop(0, on ? "#ffd88099" : "#ffc46b33");
        gr.addColorStop(1, "#ffc46b00");
        g.fillStyle = gr;
        g.fillRect(lx - r, ly - r, 2 * r, 2 * r);
      }
      // Footprints behind him along the walked trail.
      g.fillStyle = "#fff3cfcc";
      let step = 0;
      for (let fu = 40; fu < s.u - 20; fu += 55, step++) {
        const [fx, fy] = pointAt(fu);
        const fs = scaleAt(fy);
        g.beginPath();
        g.ellipse(fx + (step % 2 ? 9 : -9) * fs, fy, 7 * fs, 4 * fs, -0.4, 0, 7);
        g.fill();
      }
      g.fillStyle = "#0a062455";
      g.beginPath();
      g.ellipse(x, y, 44 * sc, 10 * sc, 0, 0, 7);
      g.fill();
      if (sheetImg.complete && sheetImg.naturalWidth) {
        const srcScale = sheetImg.naturalWidth / (SHEET.cols * SHEET.w);
        const breathe = s.frame === SHEET.rest && !reduced ? 1 + Math.sin(t * 2.2) * 0.006 : 1;
        g.save();
        g.translate(x, y + 2 * sc);
        g.scale(dirRef.current, breathe);
        g.drawImage(
          sheetImg,
          (s.frame % SHEET.cols) * SHEET.w * srcScale,
          Math.floor(s.frame / SHEET.cols) * SHEET.h * srcScale,
          SHEET.w * srcScale,
          SHEET.h * srcScale,
          -SHEET.cx * k,
          -SHEET.ground * k,
          SHEET.w * k,
          h,
        );
        g.restore();
      }
      if (!reduced) {
        g.fillStyle = "#ffffffcc";
        for (let i = 0; i < 150; i++) {
          const sx = ((i * 97 + t * (34 + (i % 5) * 11)) % 1140) - 10;
          const sy = (i * 173 + t * (30 + (i % 3) * 12) + Math.sin(t + i) * 14) % CLIMB_H;
          g.beginPath();
          g.arc(sx, sy, 1.2 + (i % 3) * 0.8, 0, 7);
          g.fill();
        }
        raf = requestAnimationFrame(draw);
      }
    };
    raf = requestAnimationFrame(draw);
    mountainImg.onload = () => { if (reduced) draw(0); };
    sheetImg.onload = () => { if (reduced) draw(0); };
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }, []);

  const reducedMotion = () =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** climbTo: walk one leg, whole step cycles, ends on standing frame. */
  const walkTo = (run: number, toU: number) =>
    new Promise<boolean>((resolve) => {
      const fromU = sceneRef.current.u;
      if (Math.abs(toU - fromU) < 1 || reducedMotion()) {
        sceneRef.current = { u: toU, frame: SHEET.rest };
        resolve(runRef.current === run);
        return;
      }
      const movement = leg(fromU, toU);
      const start = performance.now();
      const tick = () => {
        if (runRef.current !== run) { resolve(false); return; }
        const elapsed = (performance.now() - start) / 1000;
        sceneRef.current = movement.at(Math.min(elapsed, movement.time));
        if (elapsed >= movement.time) {
          sceneRef.current = { u: toU, frame: SHEET.rest };
          resolve(true);
          return;
        }
        requestAnimationFrame(tick);
      };
      tick();
    });

  const restAt = (run: number, ms: number) =>
    new Promise<boolean>((resolve) => {
      setTimeout(() => resolve(runRef.current === run), ms);
    });

  /** Walk to a target distance, stopping and resting at every camp passed. */
  const climbToU = async (run: number, targetU: number) => {
    const stops = campDistances
      .map((u, i) => ({ u, camp: i - 1 }))
      .filter(({ u }) => u > sceneRef.current.u + 1 && u < targetU - 1);
    for (const stop of stops) {
      if (!(await walkTo(run, stop.u))) return false;
      if (stop.camp >= 0) {
        setResting(stop.camp);
        if (!(await restAt(run, 700))) return false;
        setResting(null);
      }
    }
    return walkTo(run, targetU);
  };

  // showCamp on load, climbTo when live progress moves (milestone pass).
  const firstLive = useRef(true);
  useEffect(() => {
    if (watching) return;
    const run = ++runRef.current;
    const targetU = percentToU(live);
    if (firstLive.current && animateFromPercent === undefined) {
      firstLive.current = false;
      sceneRef.current = { u: targetU, frame: SHEET.rest };
      return;
    }
    firstLive.current = false;
    void climbToU(run, targetU);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, watching]);

  useEffect(() => () => { runRef.current++; }, []);

  // Replay anytime: base camp, resting at every passed camp, ending at
  // the current camp. One tap repeats it after it finishes.
  const watch = async () => {
    if (watching) {
      runRef.current++;
      setWatching(false);
      setResting(null);
      sceneRef.current = { u: percentToU(preview ? 0 : live), frame: SHEET.rest };
      return;
    }
    const run = ++runRef.current;
    const passedPercent = camps.length ? (campsReached / camps.length) * 100 : 0;
    const finalU = percentToU(preview ? 100 : Math.max(live, passedPercent));
    setWatching(true);
    setReplayed(false);
    setResting(null);
    sceneRef.current = { u: 0, frame: SHEET.rest };
    if (reducedMotion()) {
      sceneRef.current = { u: finalU, frame: SHEET.rest };
      const reached = campDistances.filter((u) => u <= finalU + 1).length - 2;
      setResting(reached >= 0 ? reached : null);
      setWatching(false);
      setReplayed(true);
      return;
    }
    if (await climbToU(run, finalU)) {
      const reached = campDistances.findIndex((u) => Math.abs(u - finalU) < 1);
      if (reached > 0) setResting(reached - 1);
      setWatching(false);
      setReplayed(true);
    }
  };

  const autoRan = useRef(false);
  useEffect(() => {
    if (!autoReplay || autoRan.current) return;
    autoRan.current = true;
    void watch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoReplay]);

  const restingCamp = resting !== null ? camps[resting] : null;
  const defaultStatus = preview
    ? `${camps.length} checkpoints across ${pages} pages. Lofi starts at base camp when you lock the pledge.`
    : pagesCounted !== undefined && totalPages
      ? `${pagesCounted} of ${totalPages} pages counted, camp ${campsReached} of ${camps.length} reached, ${Math.round(live)}% of the trail walked.`
      : `Camp ${campsReached} of ${camps.length} reached, ${Math.round(live)}% of the trail walked.`;
  const shownStatus = restingCamp
    ? `Resting at ${restingCamp.name} · Page ${restingCamp.page} · ${fmt(restingCamp.due)}`
    : statusLine ?? defaultStatus;

  return (
    <>
      <div className={`mount ${camps.length > 6 ? "dense" : ""}`}>
        <canvas
          ref={canvasRef}
          className="climb-canvas"
          width={CLIMB_W}
          height={CLIMB_H}
          role="img"
          aria-label="Lofi the Yeti walking the lantern trail with his book, resting at each camp"
        />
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
          {watching ? "■ Stop replay" : replayed ? "↻ Watch Yeti climb again" : "▶ Watch Yeti climb"}
        </button>
      </div>
    </>
  );
}

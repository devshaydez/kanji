"use client";
import { useEffect, useState } from "react";
import { logo, mountain } from "@/frontend/data";
import { dueDates, fmt } from "@/frontend/format";

const spots = [[38, 74.2, ""], [65.2, 50, "l"], [46.4, 32.4, ""], [58, 19.1, ""]] as const;
const way = [[66.4, 96.9], [43, 77], [68, 66], [62.5, 50.8], [47, 37], [65, 29], [56.6, 21]];

export interface ClimbMilestone { endPage: number; deadline: string; status?: string }

/**
 * The supplied mountain. Without milestones it previews four even camps
 * for goal setup; with real milestones it shows the goal's own camps
 * and puts Lofi at the height the API reports.
 */
export default function Climb({ pages, end, from, milestones, heightPercent }: {
  pages: number; end: string; from?: number; milestones?: ClimbMilestone[]; heightPercent?: number;
}) {
  const home = heightPercent === undefined ? 0 : Math.min(way.length - 1, Math.round((heightPercent / 100) * (way.length - 1)));
  const [at, setAt] = useState(home);
  const [walking, setWalking] = useState(false);
  useEffect(() => { if (!walking) setAt(home); }, [home, walking]);
  useEffect(() => {
    if (!walking) return;
    const t = setTimeout(() => (at < way.length - 1 ? setAt(at + 1) : setWalking(false)), 800);
    return () => clearTimeout(t);
  }, [walking, at]);
  const camps = milestones?.length
    ? milestones.slice(0, 4).map((m, i, all) => ({
        page: m.endPage, due: new Date(m.deadline),
        name: i === all.length - 1 && milestones.length <= 4 ? "Summit" : `Camp ${i + 1}`,
      }))
    : dueDates(end, from).map((due, i) => ({ page: Math.round((pages * (i + 1)) / 4), due, name: i < 3 ? `Camp ${i + 1}` : "Summit" }));
  return (
    <>
    <div className="mount">
      <img src={mountain} alt="A mountain trail with four lantern camps, the last on the summit" />
      <img className={`climber ${walking ? "on" : ""}`} src={logo} alt="Your yeti on the trail" style={{ left: `${way[at][0]}%`, top: `${way[at][1]}%`, transition: "left .8s linear, top .8s linear" }} />
      {camps.map((c, i) => (
        <div key={i} className={`camp ${spots[i][2]}`} style={{ left: `${spots[i][0]}%`, top: `${spots[i][1]}%` }}>
          <i>{i + 1}</i>
          <span><b>{c.name}</b>Page {c.page} · {fmt(c.due)}</span>
        </div>
      ))}
    </div>
    <div className="acts walkbar"><button type="button" onClick={() => { setAt(0); setWalking(true); }}>▶ Watch Yeti climb</button></div>
    </>
  );
}

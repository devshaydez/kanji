"use client";
import { mountain } from "@/frontend/data";
import { clampPercent, fullTrailPath, trailPath, trailPoint } from "@/frontend/trail";
import { logo } from "@/frontend/data";
import SnowWind from "./SnowWind";
import { checkpointSpots } from "@/frontend/checkpoints";

export type Member = {
  name: string;
  heightPercent: number;
  trailPercent?: number;
  pagesCounted?: number;
  totalPages?: number;
  you?: boolean;
};

/** Expedition mountain: checkpoints from the group schedule, every
 * member at their live trail position. */
export default function Mountain({ members, checkpointCount }: { members: Member[]; checkpointCount?: number }) {
  const you = members.find((m) => m.you);
  const yourTrail = clampPercent(you?.trailPercent ?? you?.heightPercent ?? 0);
  return (
    <div className="mount">
      <img src={mountain} alt="Members' progress on the mountain" />
      <svg className="trail-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline className="route-base" points={fullTrailPath()} vectorEffect="non-scaling-stroke" />
        {yourTrail > 0.2 && <polyline className="route-walked" points={trailPath(yourTrail)} vectorEffect="non-scaling-stroke" />}
      </svg>
      <SnowWind />
      {checkpointCount ? checkpointSpots(checkpointCount).map((spot, i) => (
        <span
          key={`checkpoint-${i}`}
          className={`checkpoint-dot ${i === checkpointCount - 1 ? "summit" : ""}`}
          title={i === checkpointCount - 1 ? "Summit" : `Camp ${i + 1}`}
          style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
        >{i + 1}</span>
      )) : null}
      {members.map((m, i) => {
        const progress = clampPercent(m.trailPercent ?? m.heightPercent);
        const at = trailPoint(progress);
        const spread = members.length > 1 ? (i - (members.length - 1) / 2) * 6 : 0;
        const label = m.pagesCounted !== undefined && m.totalPages
          ? `${m.name}, ${m.pagesCounted} of ${m.totalPages} pages, ${Math.round(progress)}% of the trail`
          : `${m.name}, ${Math.round(progress)}% of the trail`;
        return (
          <span
            key={`${m.name}-${i}`}
            className={`mate ${m.you ? "you" : ""}`}
            title={label}
            style={{ left: `${Math.min(92, Math.max(6, at[0] + spread))}%`, top: `${at[1]}%` }}
          >
            {m.you ? <img src={logo} alt="" /> : m.name[0]}
            <small>{m.name} · {Math.round(progress)}%</small>
          </span>
        );
      })}
    </div>
  );
}

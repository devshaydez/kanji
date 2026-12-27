"use client";
import { mountain } from "@/frontend/data";
import { clampPercent, fullTrailPath, trailPath, trailPoint } from "@/frontend/trail";
import LofiYeti from "./LofiYeti";
import SnowWind from "./SnowWind";

export type Member = {
  name: string;
  heightPercent: number;
  trailPercent?: number;
  pagesCounted?: number;
  totalPages?: number;
  you?: boolean;
};

/** Expedition mountain: every member sits at their live trail position. */
export default function Mountain({ members }: { members: Member[] }) {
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
            {m.you ? <LofiYeti walking={progress > 0 && progress < 100} label={label} /> : m.name[0]}
            <small>{m.name} · {Math.round(progress)}%</small>
          </span>
        );
      })}
    </div>
  );
}

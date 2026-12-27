import { logo, mountain } from "@/frontend/data";

/** Trail waypoints from the supplied design, start to summit. */
const way = [[66.4, 96.9], [43, 77], [68, 66], [62.5, 50.8], [47, 37], [65, 29], [56.6, 21]] as const;
export type Member = { name: string; heightPercent: number; you?: boolean };

export default function Mountain({ members }: { members: Member[] }) {
  return (
    <div className="mount">
      <img src={mountain} alt="Members’ progress on the mountain" />
      {members.map((m, i) => {
        const at = way[Math.min(way.length - 1, Math.round((m.heightPercent / 100) * (way.length - 1)))];
        return (
          <span key={`${m.name}-${i}`} className="mate" style={{ left: `${Math.min(92, Math.max(4, at[0] + (i - 1) * 7))}%`, top: `${at[1]}%` }}>
            {m.you ? <img src={logo} alt="" /> : m.name[0]}<small>{m.name}</small>
          </span>
        );
      })}
    </div>
  );
}

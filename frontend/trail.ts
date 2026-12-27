import { CLIMB_H, CLIMB_W, PATH, percentToU, pointAt } from "./climb";

/** Percent coordinates over the lantern mountain, from Shay's traced PATH. */
export const TRAIL_WAYPOINTS = PATH.map(
  ([x, y]) => [(x / CLIMB_W) * 100, (y / CLIMB_H) * 100] as [number, number],
);

export const clampPercent = (value: unknown) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
};

/** Continuous position along the trail for a real 0 to 100 progress value. */
export function trailPoint(percent: unknown): [number, number] {
  const [x, y] = pointAt(percentToU(clampPercent(percent)));
  return [(x / CLIMB_W) * 100, (y / CLIMB_H) * 100];
}

/** Polyline points for the walked part of the trail, ending at Lofi. */
export function trailPath(percent: unknown): string {
  const p = clampPercent(percent);
  const points: [number, number][] = [];
  const steps = Math.max(1, Math.ceil(p / 2));
  for (let i = 0; i <= steps; i++) points.push(trailPoint((p * i) / steps));
  return points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
}

export const fullTrailPath = () => trailPath(100);

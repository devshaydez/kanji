/** Shared mountain trail geometry, percent coordinates over the lantern mountain art: bottom path, past each lantern bend, to the summit flag lantern. */
export const TRAIL_WAYPOINTS = [
  [54, 99],
  [55, 93],
  [58, 87],
  [64, 80],
  [67, 73],
  [66, 66],
  [69, 60],
  [62, 55],
  [52, 51],
  [47, 45],
  [49, 40],
  [56, 35],
  [64, 31],
  [63, 26],
  [60, 20],
] as const;

const SEGMENTS = TRAIL_WAYPOINTS.slice(1).map((point, i) => {
  const prev = TRAIL_WAYPOINTS[i];
  return Math.hypot(point[0] - prev[0], point[1] - prev[1]);
});
const TOTAL_LENGTH = SEGMENTS.reduce((sum, n) => sum + n, 0);

export const clampPercent = (value: unknown) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
};

/** Continuous position along the trail for a real 0 to 100 progress value. */
export function trailPoint(percent: unknown): [number, number] {
  const p = clampPercent(percent) / 100;
  let remaining = p * TOTAL_LENGTH;
  let index = 0;
  while (index < SEGMENTS.length - 1 && remaining > SEGMENTS[index]) {
    remaining -= SEGMENTS[index];
    index++;
  }
  const local = SEGMENTS[index] ? remaining / SEGMENTS[index] : 0;
  const [x1, y1] = TRAIL_WAYPOINTS[index];
  const [x2, y2] = TRAIL_WAYPOINTS[index + 1];
  // Smoothstep keeps Lofi from snapping at waypoints while he walks.
  const eased = local * local * (3 - 2 * local);
  return [x1 + (x2 - x1) * eased, y1 + (y2 - y1) * eased];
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

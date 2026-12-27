/**
 * Shay's final climb animation, ported from yeti-climb-final.html.
 * Canvas space is the mountain picture at 1122x1402. PATH is traced
 * bottom to summit; CAMPS are indexes beside each lantern for the
 * original 4-milestone mountain (0 start, 4 summit). Goals with a
 * different milestone count get camp positions spaced proportionally
 * along the same PATH by travelled distance.
 */
export const CLIMB_W = 1122;
export const CLIMB_H = 1402;
export const SHEET = { n: 45, cols: 8, w: 246, h: 420, rest: 37, cx: 114, ground: 415 };
export const PATH: [number, number][] = [
  [600, 1385], [590, 1300], [555, 1225], [590, 1165], [690, 1110],
  [765, 1045], [755, 975], [665, 925], [585, 882], [615, 838],
  [695, 802], [738, 762], [700, 718], [605, 668], [525, 628],
  [562, 592], [672, 548], [730, 500], [722, 450], [682, 412],
  [652, 385], [655, 368],
];
export const LANTERN_CAMPS = [0, 2, 10, 14, 21];
export const LANTERNS: [number, number, number][] = [
  [472, 1185, 2], [780, 815, 10], [550, 570, 14], [688, 335, 21],
];
const HEIGHT = 182;
const STRIDE = (6 * SHEET.n * HEIGHT) / SHEET.h;
export const SPEED = STRIDE / (SHEET.n / 24);
export const EASE = 0.4;
export const REST_TIME = 2.2;
export const scaleAt = (y: number) => 0.62 + (Math.max(0, y - 365) / 935) * 1.08;

/** Distance along PATH in "yeti units", less screen farther up. */
export const U: number[] = [0];
for (let i = 1; i < PATH.length; i++) {
  const [a, b] = PATH[i - 1];
  const [c, d] = PATH[i];
  U.push(U[i - 1] + Math.hypot(c - a, (d - b) * 1.3) / scaleAt((b + d) / 2));
}
export const TOTAL_U = U[U.length - 1];

export function pointAt(u: number): [number, number] {
  const clamped = Math.max(0, Math.min(TOTAL_U, u));
  let i = 1;
  while (i < U.length - 1 && clamped > U[i]) i++;
  const k = (clamped - U[i - 1]) / (U[i] - U[i - 1]);
  return [
    PATH[i - 1][0] + (PATH[i][0] - PATH[i - 1][0]) * k,
    PATH[i - 1][1] + (PATH[i][1] - PATH[i - 1][1]) * k,
  ];
}

/** Camp distances for a milestone count: start plus one per milestone.
 * Four milestones use the exact lantern camps; any other count spaces
 * camps proportionally along PATH, summit last. */
export function campUs(count: number): number[] {
  const n = Math.max(1, Math.min(10, Math.round(count) || 1));
  if (n === 4) return LANTERN_CAMPS.map((i) => U[i]);
  return Array.from({ length: n + 1 }, (_, i) => (TOTAL_U * i) / n);
}

export const percentToU = (percent: number) =>
  (Math.min(100, Math.max(0, percent)) / 100) * TOTAL_U;
export const uToPercent = (u: number) => (u / TOTAL_U) * 100;

export interface Leg {
  time: number;
  at: (t: number) => { u: number; frame: number };
}

/** One walk between two distances: whole step cycles, so he starts
 * and ends on the standing frame, eased at both ends. */
export function leg(from: number, to: number): Leg {
  const D = to - from;
  const cycles = Math.max(1, Math.round(Math.abs(D) / STRIDE));
  const time = Math.abs(D) / SPEED + EASE;
  return {
    time,
    at(t: number) {
      if (D === 0) return { u: from, frame: SHEET.rest };
      const v = Math.abs(D) / (time - EASE);
      const x =
        t < EASE
          ? (v * t * t) / (2 * EASE)
          : t > time - EASE
            ? Math.abs(D) - (v * (time - t) ** 2) / (2 * EASE)
            : v * (t - EASE / 2);
      const k = Math.max(0, Math.min(1, x / Math.abs(D)));
      return { u: from + D * k, frame: (SHEET.rest + Math.round(k * cycles * SHEET.n)) % SHEET.n };
    },
  };
}

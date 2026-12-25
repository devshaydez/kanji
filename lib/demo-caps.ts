import type { Goal } from "./store";

/**
 * Demo money caps. Demo pledges are placed from the server demo account,
 * so creation is bounded per user, per IP and globally, even though a
 * fresh demo user can be created at any time. One active demo goal per
 * user keeps the judge cycle working: finish, cancel or settle it, then
 * start the next.
 */
export const DEMO_CAPS = {
  activePerUser: 1,
  activePerIp: 3,
  createdPerUserPerDay: 6,
  createdPerIpPerDay: 20,
  createdGlobalPerDay: 100,
} as const;

const ACTIVE = new Set(["active", "awaiting-signature"]);
const DAY_MS = 86400_000;

export function demoCapError(
  goals: Goal[],
  opts: { userId: string; ip: string; now?: number },
): string | null {
  const now = opts.now ?? Date.now();
  const demo = goals.filter((g) => g.demo);
  const mine = demo.filter((g) => g.userId === opts.userId);
  const fromIp = demo.filter((g) => g.createdIp && g.createdIp === opts.ip);
  const today = (g: Goal) => now - Date.parse(g.createdAt) < DAY_MS;

  if (mine.filter((g) => ACTIVE.has(g.status)).length >= DEMO_CAPS.activePerUser) {
    return "You already have an active demo goal. Finish, cancel or settle it before starting another demo goal.";
  }
  if (fromIp.filter((g) => ACTIVE.has(g.status)).length >= DEMO_CAPS.activePerIp) {
    return "Too many active demo goals from this connection. Finish one first, then try again.";
  }
  if (mine.filter(today).length >= DEMO_CAPS.createdPerUserPerDay) {
    return "Daily demo goal limit reached for this account. Try again tomorrow.";
  }
  if (fromIp.filter(today).length >= DEMO_CAPS.createdPerIpPerDay) {
    return "Daily demo goal limit reached for this connection. Try again tomorrow.";
  }
  if (demo.filter(today).length >= DEMO_CAPS.createdGlobalPerDay) {
    return "The demo is at its daily limit. Try again tomorrow.";
  }
  return null;
}

/**
 * Balance guard for the demo account: never place a demo pledge that
 * would take the account below a small reserve kept for fees on later
 * demo transactions (pass, cancel, settle, badge).
 */
export const DEMO_RESERVE_MIST = 50_000_000n; // 0.05 test SUI
export function demoBalanceOk(balanceMist: bigint, pledgeMist: bigint): boolean {
  return balanceMist >= pledgeMist + DEMO_RESERVE_MIST;
}

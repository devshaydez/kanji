import { packageId } from "./config";
import { splitPledge } from "./rules";

/**
 * Verify a pledge object read from Sui testnet against the goal it is
 * being attached to. Pure over the getObject response so tests can use
 * mocked chain reads. Nothing is attached unless every check passes:
 * object exists, type is this package's Pledge in the expected coin,
 * reader is the signed-in user, book, total, milestone amounts,
 * deadline and status all match the goal, and no milestone has passed
 * yet on a fresh attach.
 */
export interface PledgeExpectation {
  reader: string;
  bookId: string;
  /** Expected total in raw coin units. */
  totalRaw: bigint;
  milestoneCount: number;
  finalDeadlineMs: number;
  coinType: string;
}

export interface PledgeVerifyResult {
  ok: boolean;
  error?: string;
  totalRaw?: string;
  milestoneAmounts?: string[];
}

/** Normalize a Move type: lowercase, pad every 0x address to 64 hex. */
export function normalizeMoveType(t: string): string {
  return t
    .toLowerCase()
    .replace(/0x[0-9a-f]+/g, (a) => "0x" + a.slice(2).padStart(64, "0"))
    .replace(/\s+/g, "");
}

const normAddr = (a: string) => "0x" + a.toLowerCase().replace(/^0x/, "").padStart(64, "0");

export function verifyPledgeObject(
  response: unknown,
  expected: PledgeExpectation,
): PledgeVerifyResult {
  const obj = (response as { object?: Record<string, unknown> } | null)?.object;
  if (!obj) return { ok: false, error: "That pledge was not found on testnet. Check the id and try again." };

  const wantType = normalizeMoveType(`${packageId()}::pledge::Pledge<${expected.coinType}>`);
  const gotType = normalizeMoveType(String(obj.type || ""));
  if (gotType !== wantType) {
    return { ok: false, error: "That object is not a Kanji pledge in the expected test money. It was not attached." };
  }

  const f = (obj.json ?? {}) as Record<string, unknown>;
  if (typeof f.reader !== "string" || normAddr(f.reader) !== normAddr(expected.reader)) {
    return { ok: false, error: "That pledge belongs to a different reader. It was not attached." };
  }
  if (String(f.book_id || "") !== expected.bookId) {
    return { ok: false, error: "That pledge is for a different book. It was not attached." };
  }
  let total: bigint;
  try { total = BigInt(String(f.total_amount)); } catch {
    return { ok: false, error: "That pledge amount could not be read. It was not attached." };
  }
  if (total !== expected.totalRaw) {
    return { ok: false, error: "That pledge amount does not match this goal. It was not attached." };
  }
  const amounts = Array.isArray(f.milestone_amounts) ? f.milestone_amounts.map(String) : [];
  const wantAmounts = splitPledge(Number(expected.totalRaw), expected.milestoneCount).map(String);
  if (amounts.length !== wantAmounts.length || amounts.some((a, i) => a !== wantAmounts[i])) {
    return { ok: false, error: "That pledge milestone shares do not match this goal. It was not attached." };
  }
  if (Number(f.final_deadline_ms) !== expected.finalDeadlineMs) {
    return { ok: false, error: "That pledge deadline does not match this goal. It was not attached." };
  }
  if (Number(f.status) !== 0) {
    return { ok: false, error: "That pledge is no longer active. It was not attached." };
  }
  const passed = Array.isArray(f.passed) ? f.passed : [];
  if (passed.length !== expected.milestoneCount || passed.some(Boolean)) {
    return { ok: false, error: "That pledge already has a passed milestone. It was not attached." };
  }
  return { ok: true, totalRaw: total.toString(), milestoneAmounts: amounts };
}

/** Fetch then verify. The reader is injectable for tests. */
export async function fetchAndVerifyPledge(
  pledgeId: string,
  expected: PledgeExpectation,
  read: (id: string) => Promise<unknown>,
): Promise<PledgeVerifyResult> {
  let response: unknown;
  try {
    response = await read(pledgeId);
  } catch {
    return { ok: false, error: "That pledge was not found on testnet. Check the id and try again." };
  }
  return verifyPledgeObject(response, expected);
}

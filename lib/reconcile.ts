import { packageId } from "./config";
import { normalizeMoveType } from "./pledge-verify";
import { splitPledge } from "./rules";
import type { Goal } from "./store";

export interface ReconcileExpectation {
  pledgeId: string;
  coinType: string;
  /** Signed-in reader address when known. Demo goals may omit it. */
  reader?: string;
  /** Raw total when known (amountRaw). */
  totalRaw?: string;
}
export interface ReconcileResult {
  ok: boolean;
  changed: boolean;
  chainStatus: "active" | "settled" | "cancelled" | null;
  error?: string;
  note: string;
  charityMicro?: number;
  returnedMicro?: number;
}

const normAddr = (a: string) => "0x" + a.toLowerCase().replace(/^0x/, "").padStart(64, "0");

function objectFields(response: unknown) {
  const obj = (response as { object?: Record<string, unknown> } | null)?.object;
  if (!obj) return null;
  return { obj, fields: (obj.json ?? {}) as Record<string, unknown> };
}

/** Verify a transaction response succeeded and touched this pledge. */
export function verifyTxForPledge(response: unknown, pledgeId: string, digest: string): { ok: boolean; error?: string } {
  const root = response as Record<string, unknown> | null;
  const tx = (root?.Transaction ?? root?.transaction ?? root) as Record<string, unknown> | null;
  if (!tx || typeof tx !== "object") return { ok: false, error: "That transaction was not found on testnet. Nothing was changed." };
  const txDigest = String(tx.digest ?? "");
  if (txDigest && txDigest !== digest) return { ok: false, error: "That transaction digest does not match. Nothing was changed." };
  const status = tx.status as { success?: boolean } | string | undefined;
  if (root?.FailedTransaction || (typeof status === "object" && status?.success === false)) {
    return { ok: false, error: "That transaction failed on testnet. Nothing was changed." };
  }
  const effects = tx.effects as { changedObjects?: { objectId?: string }[] } | undefined;
  const changed = effects?.changedObjects?.map((o) => String(o.objectId ?? "").toLowerCase()) ?? [];
  const events = JSON.stringify(tx.events ?? "");
  if (changed.length && !changed.includes(pledgeId.toLowerCase()) && !events.toLowerCase().includes(pledgeId.toLowerCase().replace(/^0x/, ""))) {
    return { ok: false, error: "That transaction did not touch this pledge. Nothing was changed." };
  }
  if (!changed.length && !events.toLowerCase().includes(pledgeId.toLowerCase().replace(/^0x/, ""))) {
    return { ok: false, error: "That transaction could not be tied to this pledge. Nothing was changed." };
  }
  return { ok: true };
}

/**
 * Reconcile goal state from the pledge object itself. Pure over the
 * getObject response so tests use mocked chain reads. Only a verified
 * cancelled or settled status changes the goal, and repeat calls are
 * idempotent. Amounts derive from the chain passed flags and the goal
 * shares, which were verified against the pledge on attach.
 */
export function reconcileGoalFromPledge(
  goal: Goal,
  response: unknown,
  expected: ReconcileExpectation,
  digest?: string,
): ReconcileResult {
  const parsed = objectFields(response);
  if (!parsed) return { ok: false, changed: false, chainStatus: null, error: "That pledge was not found on testnet. Nothing was changed.", note: "Nothing was changed." };
  const { obj, fields } = parsed;
  const objectId = String(obj.objectId ?? obj.id ?? "");
  if (objectId && normAddr(objectId) !== normAddr(expected.pledgeId)) {
    return { ok: false, changed: false, chainStatus: null, error: "That pledge does not match this goal. Nothing was changed.", note: "Nothing was changed." };
  }
  const wantType = normalizeMoveType(`${packageId()}::pledge::Pledge<${expected.coinType}>`);
  if (normalizeMoveType(String(obj.type || "")) !== wantType) {
    return { ok: false, changed: false, chainStatus: null, error: "That object is not this goal pledge in the expected test money. Nothing was changed.", note: "Nothing was changed." };
  }
  if (String(fields.book_id || "") !== goal.bookId) {
    return { ok: false, changed: false, chainStatus: null, error: "That pledge is for a different book. Nothing was changed.", note: "Nothing was changed." };
  }
  if (expected.reader && typeof fields.reader === "string" && normAddr(fields.reader) !== normAddr(expected.reader)) {
    return { ok: false, changed: false, chainStatus: null, error: "That pledge belongs to a different reader. Nothing was changed.", note: "Nothing was changed." };
  }
  if (expected.totalRaw && String(fields.total_amount) !== expected.totalRaw) {
    return { ok: false, changed: false, chainStatus: null, error: "That pledge amount does not match this goal. Nothing was changed.", note: "Nothing was changed." };
  }
  const amounts = Array.isArray(fields.milestone_amounts) ? fields.milestone_amounts.map(String) : [];
  if (expected.totalRaw) {
    const want = splitPledge(Number(expected.totalRaw), goal.milestones.length).map(String);
    if (amounts.length !== want.length || amounts.some((a, i) => a !== want[i])) {
      return { ok: false, changed: false, chainStatus: null, error: "That pledge milestone shares do not match this goal. Nothing was changed.", note: "Nothing was changed." };
    }
  }
  const statusCode = Number(fields.status);
  const chainStatus = statusCode === 2 ? "cancelled" : statusCode === 1 ? "settled" : statusCode === 0 ? "active" : null;
  if (!chainStatus) return { ok: false, changed: false, chainStatus: null, error: "That pledge status could not be read. Nothing was changed.", note: "Nothing was changed." };
  if (chainStatus === "active") {
    return { ok: true, changed: false, chainStatus, note: "The pledge is still active on testnet, so the goal was not marked finished." };
  }
  const passed = Array.isArray(fields.passed) ? fields.passed.map(Boolean) : goal.milestones.map((m) => m.status === "passed");
  if (passed.length !== goal.milestones.length) {
    return { ok: false, changed: false, chainStatus, error: "That pledge milestone state does not match this goal. Nothing was changed.", note: "Nothing was changed." };
  }
  const already = goal.status === chainStatus;
  if (chainStatus === "cancelled") {
    goal.status = "cancelled";
    goal.returnedMicro = goal.pledgeMicro;
    goal.charityMicro = 0;
    if (digest) goal.onChain.cancelDigest = digest;
    return { ok: true, changed: !already, chainStatus, note: already ? "Goal already reconciled as cancelled." : "Cancel confirmed on testnet. Full pledge marked returned.", returnedMicro: goal.returnedMicro, charityMicro: 0 };
  }
  let charityMicro = 0;
  let returnedMicro = 0;
  goal.milestones.forEach((m, i) => {
    if (passed[i]) {
      m.status = "passed";
      returnedMicro += m.shareMicro;
    } else {
      // Includes a pending-payout milestone if someone settled directly
      // on-chain: the contract cannot see the off-chain check-in pass.
      m.status = "to-charity";
      charityMicro += m.shareMicro;
    }
  });
  goal.status = "settled";
  goal.charityMicro = charityMicro;
  goal.returnedMicro = returnedMicro;
  if (digest) goal.onChain.settleDigest = digest;
  return { ok: true, changed: !already, chainStatus, note: already ? "Goal already reconciled as settled." : "Settle confirmed on testnet. Unpassed shares marked to the Lofi Foundation.", charityMicro, returnedMicro };
}

export async function fetchAndReconcileGoal(
  goal: Goal,
  expected: ReconcileExpectation,
  readPledge: (id: string) => Promise<unknown>,
  digest?: string,
  readTransaction?: (digest: string) => Promise<unknown>,
): Promise<ReconcileResult> {
  if (digest) {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,64}$/.test(digest)) {
      return { ok: false, changed: false, chainStatus: null, error: "That transaction digest is not valid. Nothing was changed.", note: "Nothing was changed." };
    }
    if (readTransaction) {
      let txResponse: unknown;
      try { txResponse = await readTransaction(digest); } catch {
        return { ok: false, changed: false, chainStatus: null, error: "That transaction was not found on testnet. Nothing was changed.", note: "Nothing was changed." };
      }
      const txCheck = verifyTxForPledge(txResponse, expected.pledgeId, digest);
      if (!txCheck.ok) return { ok: false, changed: false, chainStatus: null, error: txCheck.error, note: "Nothing was changed." };
    }
  }
  let response: unknown;
  try { response = await readPledge(expected.pledgeId); } catch {
    return { ok: false, changed: false, chainStatus: null, error: "That pledge was not found on testnet. Nothing was changed.", note: "Nothing was changed." };
  }
  return reconcileGoalFromPledge(goal, response, expected, digest);
}

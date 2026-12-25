import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { pledgeCoinType } from "@/lib/config";
import { readPledge, readTransaction } from "@/lib/chain";
import { fetchAndReconcileGoal } from "@/lib/reconcile";
import { decorateGoal } from "@/lib/lofi";
export const dynamic = "force-dynamic";
/**
 * After a signed-in reader signs cancel or settle, call this with the
 * optional transaction digest. The pledge object is read from testnet
 * and the goal is updated only on verified cancelled or settled chain
 * state. Wrong pledge or digest changes nothing. Repeat calls are
 * idempotent.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("reconcile", user.id, 60, 3600_000);
  if (limited) return limited;
  const state = await getState();
  const goalId = (await ctx.params).id;
  const goal = state.goals.find((g) => g.id === goalId && g.userId === user.id);
  if (!goal) return err("Goal not found", 404);
  if (!goal.onChain.pledgeId) return err("This goal has no pledge on testnet to reconcile.", 409);
  const b = await body(req);
  const digest = typeof b.digest === "string" && b.digest ? b.digest : undefined;
  const result = await fetchAndReconcileGoal(
    goal,
    {
      pledgeId: goal.onChain.pledgeId,
      coinType: goal.onChain.coinType || pledgeCoinType(),
      reader: goal.demo ? undefined : user.address,
      totalRaw: goal.onChain.amountRaw,
    },
    readPledge,
    digest,
    readTransaction,
  );
  if (!result.ok) return err(result.error || "Reconcile failed. Nothing was changed.", 422);
  // A settled chain state overrides a pending payout locally, because
  // the contract cannot see the off-chain check-in. Label it plainly.
  for (const checkin of state.checkins) {
    if (checkin.goalId === goal.id && checkin.status === "pending-payout" && result.chainStatus === "settled") {
      checkin.status = "payout-settled-to-charity";
      checkin.payoutError = "Settle landed on testnet before payout confirmed, so this share went to charity.";
    }
  }
  await saveState();
  return json({ goal: decorateGoal(goal), reconcile: result, note: result.note });
}

import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { buildCancelTx, keypairFromEnv, signAndExecute, suiClient } from "@/lib/chain";
export const dynamic = "force-dynamic";
/**
 * Cancel a pledge in full. Reader only, within 24 hours, nothing passed.
 * Demo pledges are cancelled on testnet by the demo account. A signed-in
 * reader gets transaction bytes to sponsor and sign; the goal is only
 * marked cancelled once the cancel actually lands or was local only.
 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const goalIdParam = (await ctx.params).id;
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const goal = state.goals.find((g) => g.id === goalIdParam && g.userId === user.id);
  if (!goal) return err("Goal not found", 404);
  if (goal.status === "cancelled" || goal.status === "settled")
    return err("This goal is already finished", 409);
  if (goal.milestones.some((m) => m.status === "passed" || m.status === "pending-payout"))
    return err("A milestone has already passed or is waiting for payout confirmation, so this pledge can no longer be cancelled in full", 409);
  if (Date.now() - Date.parse(goal.createdAt) > 24 * 3600_000 && !goal.demo)
    return err("The 24 hour cancel window has passed", 409);

  let note = "Cancelled locally. This goal was not on-chain.";
  let onChain = false;
  let digest: string | null = null;
  let explorer: string | null = null;
  let txKindBytes: string | null = null;

  if (goal.onChain.pledgeId && goal.demo) {
    const kp = keypairFromEnv("DEMO_ACCOUNT_SECRET_KEY");
    if (!kp)
      return err("This demo pledge is on testnet but the demo account is not configured, so it cannot be cancelled from here.", 503);
    try {
      const result = await signAndExecute(
        buildCancelTx(kp.toSuiAddress(), goal.onChain.pledgeId, goal.onChain.coinType),
        kp,
      );
      digest = result.digest;
      explorer = result.explorer;
      onChain = true;
      goal.onChain.cancelDigest = digest;
      note = `Cancelled on testnet. Transaction ${digest}`;
    } catch (e) {
      return err(`Cancel did not go through: ${e instanceof Error ? e.message : "unknown error"}`, 502);
    }
  } else if (goal.onChain.pledgeId) {
    if (!user.address) return err("Your account address is not known yet. Sign in again and retry.", 409);
    const tx = buildCancelTx(user.address, goal.onChain.pledgeId, goal.onChain.coinType);
    const kind = await tx.build({ client: suiClient() as never, onlyTransactionKind: true });
    txKindBytes = Buffer.from(kind).toString("base64");
    note = "Cancel transaction prepared. Sponsor and sign it, then call the reconcile route with the digest. This goal is not cancelled yet.";
    return json({
      goal,
      note,
      refundMicro: goal.pledgeMicro,
      txKindBytes,
      reconcilePath: `/api/goals/${goal.id}/reconcile`,
      onChain: { onChain: false, digest: null, explorer: null, pledgeId: goal.onChain.pledgeId, note },
    });
  }

  goal.status = "cancelled";
  goal.returnedMicro = goal.pledgeMicro;
  await saveState();
  return json({
    goal,
    note,
    refundMicro: goal.pledgeMicro,
    txKindBytes,
    onChain: { onChain, digest, explorer, pledgeId: goal.onChain.pledgeId ?? null, note },
  });
}

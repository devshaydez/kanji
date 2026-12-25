import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { buildSettleTx, keypairFromEnv, signAndExecute, suiClient } from "@/lib/chain";
import { graceState, settleTimeReached } from "@/lib/grace";
import { hasOpenDispute } from "@/lib/disputes";
export const dynamic = "force-dynamic";
/**
 * Settle after the final deadline: unpassed shares go to charity.
 * Anyone may sign a settle, so the server executes it with the demo or
 * verifier account when configured. Without a server account, a signed-in
 * reader gets transaction bytes to sponsor and sign. The goal is only
 * marked settled once the settle lands or was local only.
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
  if (goal.milestones.some((m) => m.status === "pending-payout")) {
    return json({
      error: "A passed check-in is waiting for payout confirmation. Retry payout first. This goal will not be settled to charity while that share is pending.",
      code: "pending-payout",
      pendingMilestones: goal.milestones.filter((m) => m.status === "pending-payout").map((m) => ({ index: m.index, checkinId: m.payoutCheckinId ?? null, retryPayoutPath: m.payoutCheckinId ? `/api/checkins/${m.payoutCheckinId}/retry-payout` : null })),
    }, 409);
  }
  if (hasOpenDispute(state, goal.id)) {
    return json({
      error: "A dispute is open on this goal. Settlement is held until a person reviews it. Lofi is holding your place at camp.",
      code: "dispute-hold",
      grace: graceState(goal),
    }, 409);
  }
  const unpassed = goal.milestones.filter((m) => m.status !== "passed");
  if (!unpassed.length)
    return err("Every milestone passed, so there is nothing to settle. Mint the completion badge instead.", 409);
  // Fair payouts: settle opens only after the final deadline plus the
  // 48-hour grace period, on-chain and here. Demo goals keep the same
  // rule; their final deadline is minutes away, grace still applies.
  if (!settleTimeReached(goal) && (goal.onChain.pledgeId || !goal.demo))
    return json({
      error: `Settlement is held during the 48-hour grace period. It opens at ${graceState(goal).settleOpensAt}. Dispute a result before then if it looks wrong.`,
      code: "grace-period",
      grace: graceState(goal),
    }, 409);
  const charityMicro = unpassed.reduce((s, m) => s + m.shareMicro, 0);
  let note = "Settled locally. This goal was not on-chain, so no test money moved.";
  let onChain = false;
  let digest: string | null = null;
  let explorer: string | null = null;
  let txKindBytes: string | null = null;

  if (goal.onChain.pledgeId) {
    const kp = keypairFromEnv(goal.demo ? "DEMO_ACCOUNT_SECRET_KEY" : "VERIFIER_SECRET_KEY");
    if (kp) {
      try {
        const result = await signAndExecute(
          buildSettleTx(kp.toSuiAddress(), goal.onChain.pledgeId, goal.onChain.coinType),
          kp,
        );
        digest = result.digest;
        explorer = result.explorer;
        onChain = true;
        goal.onChain.settleDigest = digest;
        note = `Settled on testnet. Unpassed shares went to charity. Transaction ${digest}`;
      } catch (e) {
        return err(`Settle did not go through: ${e instanceof Error ? e.message : "unknown error"}`, 502);
      }
    } else if (user.address) {
      const tx = buildSettleTx(user.address, goal.onChain.pledgeId, goal.onChain.coinType);
      const kind = await tx.build({ client: suiClient() as never, onlyTransactionKind: true });
      txKindBytes = Buffer.from(kind).toString("base64");
      note = "Settle transaction prepared. Sponsor and sign it, then call the reconcile route with the digest. This goal is not settled yet.";
      return json({
        goal,
        charityMicro,
        note,
        txKindBytes,
        reconcilePath: `/api/goals/${goal.id}/reconcile`,
        onChain: { onChain: false, digest: null, explorer: null, pledgeId: goal.onChain.pledgeId, note },
      });
    } else {
      return err("This pledge is on testnet but no server account is configured to settle it.", 503);
    }
  }

  for (const m of unpassed) m.status = "to-charity";
  goal.charityMicro = charityMicro;
  goal.status = "settled";
  await saveState();
  return json({
    goal,
    charityMicro,
    note,
    txKindBytes,
    onChain: { onChain, digest, explorer, pledgeId: goal.onChain.pledgeId ?? null, note },
  });
}

import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { disputeCopy } from "@/lib/disputes";
import { explorerTx, readTransaction } from "@/lib/chain";
import { verifyTxForPledge } from "@/lib/reconcile";
export const dynamic = "force-dynamic";

/** Confirm a signed open_dispute transaction landed on testnet. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const disputeId = (await ctx.params).id;
  const dispute = state.disputes.find((d) => d.id === disputeId && d.userId === user.id);
  if (!dispute) return err("Dispute not found", 404);
  if (dispute.onChain.onChain)
    return json({ dispute, copy: disputeCopy(dispute), note: "Already confirmed on testnet." });
  const b = await body(req);
  const digest = String(b.digest || "");
  if (!digest) return err("Send the dispute transaction digest to confirm the on-chain hold.");
  const goal = state.goals.find((g) => g.id === dispute.goalId);
  if (!goal?.onChain.pledgeId) return err("This goal has no pledge on testnet.", 409);
  let tx: unknown;
  try {
    tx = await readTransaction(digest);
  } catch {
    return err("That transaction was not found on testnet. Nothing was changed.", 422);
  }
  const verified = verifyTxForPledge(tx, goal.onChain.pledgeId, digest);
  if (!verified.ok) return err(verified.error || "That transaction did not verify.", 422);
  dispute.onChain = {
    onChain: true,
    digest,
    explorer: explorerTx(digest),
    note: `Dispute hold is on testnet. Settlement is blocked on-chain until a reviewer resolves it. Transaction ${digest}`,
  };
  await saveState();
  return json({ dispute, copy: disputeCopy(dispute) });
}

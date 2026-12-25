import { json, err, body } from "@/lib/http";
import { getState, saveState } from "@/lib/store";
import { buildCancelTx, keypairFromEnv, signAndExecute } from "@/lib/chain";
import { checkReviewerAuth } from "@/lib/reviewer-auth";
export const dynamic = "force-dynamic";
/**
 * Operator cleanup for abandoned demo goals (reviewer-secret gated).
 * Cancels demo pledges older than minAgeMinutes with nothing passed,
 * refunding the demo account on testnet and freeing demo caps. Signed-in
 * goals are never touched.
 */
export async function POST(req: Request) {
  const gate = checkReviewerAuth(req);
  if (!gate.ok) return err(gate.error, gate.status);
  const b = await body(req);
  const minAgeMinutes = Math.min(1440, Math.max(1, Number(b.minAgeMinutes) || 30));
  const state = await getState();
  const kp = keypairFromEnv("DEMO_ACCOUNT_SECRET_KEY");
  const stale = state.goals.filter(
    (g) =>
      g.demo &&
      (g.status === "active" || g.status === "awaiting-signature") &&
      Date.now() - Date.parse(g.createdAt) > minAgeMinutes * 60_000 &&
      !g.milestones.some((m) => m.status === "passed" || m.status === "pending-payout"),
  );
  const cleaned: { goalId: string; digest: string | null; error?: string }[] = [];
  for (const goal of stale.slice(0, 20)) {
    try {
      let digest: string | null = null;
      if (goal.onChain.pledgeId) {
        if (!kp) throw new Error("demo account not configured");
        const result = await signAndExecute(
          buildCancelTx(kp.toSuiAddress(), goal.onChain.pledgeId, goal.onChain.coinType),
          kp,
        );
        digest = result.digest;
        goal.onChain.cancelDigest = digest;
      }
      goal.status = "cancelled";
      goal.returnedMicro = goal.pledgeMicro;
      cleaned.push({ goalId: goal.id, digest });
    } catch (e) {
      cleaned.push({ goalId: goal.id, digest: null, error: e instanceof Error ? e.message : "unknown" });
    }
  }
  if (cleaned.some((c) => !c.error)) await saveState();
  return json({ cleaned, minAgeMinutes });
}

import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { buildMintBadgeTx, keypairFromEnv, signAndExecute, suiClient } from "@/lib/chain";
export const dynamic = "force-dynamic";
/**
 * Mint the completion badge once every milestone has passed. The badge is
 * reader only and cannot be transferred. Demo pledges are minted on
 * testnet by the demo account. A signed-in reader gets transaction bytes
 * to sponsor and sign. Local goals get a local badge, labelled as such.
 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const goalIdParam = (await ctx.params).id;
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const goal = state.goals.find((g) => g.id === goalIdParam && g.userId === user.id);
  if (!goal) return err("Goal not found", 404);
  if (!goal.milestones.every((m) => m.status === "passed"))
    return err("Pass every milestone first. The summit badge is for reaching the top with Lofi.", 409);
  if (goal.onChain.badgeId) {
    return json({
      goal,
      note: "Summit badge already minted on testnet.",
      txKindBytes: null,
      onChain: {
        onChain: true,
        badgeId: goal.onChain.badgeId,
        digest: goal.onChain.badgeDigest ?? null,
        pledgeId: goal.onChain.pledgeId ?? null,
        note: "Summit badge already minted on testnet.",
      },
    });
  }

  let note = "Summit badge earned locally. This goal was not on-chain.";
  let onChain = false;
  let digest: string | null = null;
  let explorer: string | null = null;
  let badgeId: string | null = null;
  let txKindBytes: string | null = null;

  if (goal.onChain.pledgeId && goal.demo) {
    const kp = keypairFromEnv("DEMO_ACCOUNT_SECRET_KEY");
    if (!kp)
      return err("This demo pledge is on testnet but the demo account is not configured, so the badge cannot be minted from here.", 503);
    try {
      const result = await signAndExecute(
        buildMintBadgeTx(kp.toSuiAddress(), goal.onChain.pledgeId, goal.onChain.coinType),
        kp,
      );
      digest = result.digest;
      explorer = result.explorer;
      badgeId = result.badgeId ?? null;
      onChain = true;
      goal.onChain.badgeId = result.badgeId;
      goal.onChain.badgeDigest = digest;
      note = `Summit badge minted on testnet. Transaction ${digest}`;
    } catch (e) {
      return err(`Badge mint did not go through: ${e instanceof Error ? e.message : "unknown error"}`, 502);
    }
  } else if (goal.onChain.pledgeId) {
    if (!user.address) return err("Your account address is not known yet. Sign in again and retry.", 409);
    const tx = buildMintBadgeTx(user.address, goal.onChain.pledgeId, goal.onChain.coinType);
    const kind = await tx.build({ client: suiClient() as never, onlyTransactionKind: true });
    txKindBytes = Buffer.from(kind).toString("base64");
    note = "Summit badge transaction prepared. Sponsor and sign it, then reconcile or re-read the goal.";
    return json({
      goal,
      note,
      txKindBytes,
      onChain: { onChain: false, badgeId: null, digest: null, explorer: null, pledgeId: goal.onChain.pledgeId, note },
    });
  }

  if (!user.badges.includes("Summit badge")) user.badges.push("Summit badge");
  if (!user.badges.includes("Finished a pledge")) user.badges.push("Finished a pledge");
  await saveState();
  return json({
    goal,
    note,
    txKindBytes,
    onChain: { onChain, badgeId, digest, explorer, pledgeId: goal.onChain.pledgeId ?? null, note },
  });
}

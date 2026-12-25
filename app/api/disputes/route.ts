import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState, uid, type Dispute } from "@/lib/store";
import { disputeCopy, disputeOpenError } from "@/lib/disputes";
import { graceState } from "@/lib/grace";
import {
  buildOpenDisputeTx,
  keypairFromEnv,
  signAndExecute,
  suiClient,
} from "@/lib/chain";
export const dynamic = "force-dynamic";

/**
 * Open a dispute on a milestone result. Settlement is held locally at
 * once and on-chain once open_dispute lands: demo goals are signed by
 * the demo account (the pledge reader), signed-in readers get
 * transaction bytes to sponsor and sign, then confirm with the digest.
 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("disputes", user.id, 20, 3600_000);
  if (limited) return limited;
  const b = await body(req);
  const state = await getState();
  const goal = state.goals.find((g) => g.id === String(b.goalId || "") && g.userId === user.id);
  if (!goal) return err("Goal not found", 404);
  const milestoneIndex = Number(b.milestoneIndex ?? -1);
  const problem = disputeOpenError(state, goal, milestoneIndex);
  if (problem) return err(problem.error, problem.status);
  const reason = String(b.reason || "").trim().slice(0, 1000);
  if (reason.length < 10)
    return err("Say briefly why the result looks wrong, so the reviewer can check it.");
  const checkin = b.checkinId
    ? state.checkins.find((c) => c.id === String(b.checkinId) && c.userId === user.id)
    : state.checkins
        .filter((c) => c.goalId === goal.id && c.milestoneIndex === milestoneIndex)
        .pop();

  const dispute: Dispute = {
    id: uid(),
    userId: user.id,
    goalId: goal.id,
    milestoneIndex,
    checkinId: checkin?.id,
    reason,
    status: "open",
    createdAt: new Date().toISOString(),
    onChain: { onChain: false, note: "Dispute recorded. Settlement is held while a person reviews it." },
  };
  let txKindBytes: string | null = null;

  if (goal.onChain.pledgeId) {
    if (goal.demo) {
      const kp = keypairFromEnv("DEMO_ACCOUNT_SECRET_KEY");
      if (kp) {
        try {
          const result = await signAndExecute(
            buildOpenDisputeTx(kp.toSuiAddress(), goal.onChain.pledgeId, milestoneIndex, goal.onChain.coinType),
            kp,
          );
          dispute.onChain = {
            onChain: true,
            digest: result.digest,
            explorer: result.explorer,
            note: `Dispute hold is on testnet. Settlement is blocked on-chain until a reviewer resolves it. Transaction ${result.digest}`,
          };
        } catch (e) {
          dispute.onChain.note = `Dispute recorded and settlement held here, but the on-chain hold did not land: ${e instanceof Error ? e.message : "unknown error"}`;
        }
      }
    } else if (user.address) {
      const tx = buildOpenDisputeTx(user.address, goal.onChain.pledgeId, milestoneIndex, goal.onChain.coinType);
      const kind = await tx.build({ client: suiClient() as never, onlyTransactionKind: true });
      txKindBytes = Buffer.from(kind).toString("base64");
      dispute.onChain.note =
        "Dispute recorded and settlement held here. Sponsor and sign the dispute transaction to put the hold on testnet, then confirm it with the digest.";
    }
  }

  state.disputes.push(dispute);
  await saveState();
  return json(
    {
      dispute,
      txKindBytes,
      confirmPath: txKindBytes ? `/api/disputes/${dispute.id}` : null,
      grace: graceState(goal),
      copy: disputeCopy(dispute),
      note: "Settlement is held while a person reviews this. Lofi is holding your place at camp.",
    },
    201,
  );
}

export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const disputes = state.disputes.filter((d) => d.userId === user.id);
  return json({ disputes: disputes.map((d) => ({ ...d, copy: disputeCopy(d) })) });
}

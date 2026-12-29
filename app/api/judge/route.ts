import { json, err, rateLimit, clientKey } from "@/lib/http";
import { getState, saveState, newUser } from "@/lib/store";
import { setSession } from "@/lib/auth";
import { demoAddress, buildDemoPledgeTx, getBalances, keypairFromEnv, signAndExecute } from "@/lib/chain";
import { SUI_TYPE, demoPledgeMist } from "@/lib/config";
import { demoBalanceOk } from "@/lib/demo-caps";
import { buildJudgeGoal, JUDGE_BOOK_ID } from "@/lib/judge";
import { decorateGoal } from "@/lib/lofi";
export const dynamic = "force-dynamic";
/** Fresh judge demo account + prepared Camp 1 goal on every visit. */
export async function POST(req: Request) {
  const ip = clientKey(req);
  const limited = rateLimit("judge", ip, 30, 3600_000);
  if (limited) return limited;
  const state = await getState();
  const today = state.goals.filter((g) => g.judgePreview && Date.now() - Date.parse(g.createdAt) < 86400_000);
  if (today.length >= 200) return err("Judge preview is at its daily limit. Try the live app with Google instead.", 429);
  const user = newUser("Judge preview", true, "judge-preview", demoAddress() ?? undefined);
  user.settings.onboardingCompleted = true;
  const goal = buildJudgeGoal(user.id, ip);
  const kp = keypairFromEnv("DEMO_ACCOUNT_SECRET_KEY");
  if (kp) {
    try {
      const amountMist = demoPledgeMist();
      const balances = await getBalances(kp.toSuiAddress());
      if (!demoBalanceOk(BigInt(balances.sui), amountMist)) throw new Error("demo balance below reserve");
      const tx = buildDemoPledgeTx({ sender: kp.toSuiAddress(), bookId: JUDGE_BOOK_ID, milestoneCount: 2, finalDeadlineMs: Date.parse(goal.finalDeadline), amountMist });
      const result = await signAndExecute(tx, kp);
      goal.onChain = { onChain: Boolean(result.pledgeId), pledgeId: result.pledgeId, digest: result.digest, explorer: result.explorer, coinType: SUI_TYPE, amountRaw: amountMist.toString(), note: result.pledgeId ? "Judge preview pledge is on testnet in demo test SUI, placed directly with no swap. Test money is fake." : "Judge preview pledge transaction landed but no pledge object was found. This preview is local only." };
    } catch (e) {
      goal.onChain = { onChain: false, note: `Judge preview pledge did not go through: ${e instanceof Error ? e.message : "unknown error"}. This preview is local only.` };
    }
  } else goal.onChain = { onChain: false, note: "Judge preview, not on-chain: demo account is not configured on this deployment." };
  state.users.push(user); state.goals.push(goal);
  await saveState(); await setSession(user.id);
  return json({ judgePreview: true, user: { id: user.id, name: user.name, demo: true }, goal: decorateGoal(goal), readPath: `/books/${JUDGE_BOOK_ID}/read?goal=${goal.id}`, note: "Judge preview. Fresh demo account, prepared one-page Camp 1, test money is fake. Normal accounts keep the normal rules." }, 201);
}

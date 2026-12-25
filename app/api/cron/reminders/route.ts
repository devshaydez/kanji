import { json, err, body } from "@/lib/http";
import { getState, saveState } from "@/lib/store";
import { env } from "@/lib/config";
import {
  buildExtendDeadlineTx,
  buildSettleTx,
  keypairFromEnv,
  signAndExecute,
} from "@/lib/chain";
/**
 * Cron: reminders due, outage deadline extension, settle expired pledges.
 * Requires the CRON_SECRET header when configured. Outage extension moves
 * the on-chain final deadline through the verifier when a pledge exists,
 * because a pass after the final deadline would otherwise be rejected
 * on-chain. Without a verifier or demo account it is report-only and
 * says so.
 */
export async function POST(req: Request) {
  const secret = env("CRON_SECRET");
  if (secret && req.headers.get("x-cron-secret") !== secret) return err("Bad cron secret", 401);
  const b = await body(req);
  const state = await getState();
  const now = Date.now();
  const remindersDue: { userId: string; goalId: string; milestoneIndex: number; deadline: string }[] = [];
  const settled: string[] = [];
  const extended: string[] = [];
  const reportOnly = !(env("VERIFIER_SECRET_KEY") || env("DEMO_ACCOUNT_SECRET_KEY"));
  for (const goal of state.goals) {
    if (goal.status !== "active") continue;
    const user = state.users.find((u) => u.id === goal.userId);
    for (const m of goal.milestones) {
      if (m.status === "open" && user?.settings.reminders) {
        const msLeft = Date.parse(m.deadline) - now;
        const key = `${goal.id}:${m.index}:${new Date(now).toISOString().slice(0, 10)}`;
        if (msLeft > 0 && msLeft < 48 * 3600_000 && !state.remindersSent.includes(key)) {
          remindersDue.push({ userId: goal.userId, goalId: goal.id, milestoneIndex: m.index, deadline: m.deadline });
          state.remindersSent.push(key);
        }
      }
    }
    if (b.outage && !state.outageExtendedFor.includes(goal.id)) {
      const extendMs = Math.min(7, Math.max(1, Number(b.outageDays ?? 1))) * 86400_000;
      const newFinalMs = Date.parse(goal.finalDeadline) + extendMs;
      let label = `${goal.id}: deadlines extended locally`;
      if (goal.onChain.pledgeId) {
        const kp = keypairFromEnv("VERIFIER_SECRET_KEY");
        if (kp) {
          try {
            const { digest } = await signAndExecute(
              buildExtendDeadlineTx(kp.toSuiAddress(), goal.onChain.pledgeId, newFinalMs, goal.onChain.coinType),
              kp,
            );
            label = `${goal.id}: final deadline extended on testnet ${digest}`;
          } catch (e) {
            label = `${goal.id}: on-chain extension failed ${e instanceof Error ? e.message : "unknown"}`;
          }
        } else {
          label = `${goal.id}: deadlines extended locally only, verifier not configured for the on-chain extension`;
        }
      }
      for (const m of goal.milestones) if (m.status === "open") m.deadline = new Date(Date.parse(m.deadline) + extendMs).toISOString();
      goal.finalDeadline = new Date(newFinalMs).toISOString();
      state.outageExtendedFor.push(goal.id);
      extended.push(label);
    }
    if (now > Date.parse(goal.finalDeadline)) {
      if (reportOnly) { settled.push(`${goal.id}: expired, report only (no verifier or demo account configured)`); continue; }
      if (goal.onChain.pledgeId) {
        const kp = keypairFromEnv(goal.demo ? "DEMO_ACCOUNT_SECRET_KEY" : "VERIFIER_SECRET_KEY");
        if (!kp) { settled.push(`${goal.id}: expired, no server account for this goal`); continue; }
        try {
          const { digest } = await signAndExecute(
            buildSettleTx(kp.toSuiAddress(), goal.onChain.pledgeId, goal.onChain.coinType),
            kp,
          );
          goal.onChain.settleDigest = digest;
          settled.push(`${goal.id}: settled on testnet ${digest}`);
        } catch (e) {
          settled.push(`${goal.id}: settle failed ${e instanceof Error ? e.message : "unknown"}`);
          continue;
        }
      } else {
        settled.push(`${goal.id}: settled locally, not on-chain`);
      }
      for (const m of goal.milestones) if (m.status !== "passed") { m.status = "to-charity"; goal.charityMicro += m.shareMicro; }
      goal.status = "settled";
    }
  }
  await saveState();
  return json({ remindersDue, extended, settled, reportOnly, note: reportOnly ? "Report only: no verifier or demo account is configured, so no on-chain settle was attempted. Reminders are listed for the sender to deliver." : "Reminders are listed for the sender to deliver." });
}

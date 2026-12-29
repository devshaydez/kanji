import { json, err, body } from "@/lib/http";
import { getState, saveState } from "@/lib/store";
import { env } from "@/lib/config";
import { checkCronAuth } from "@/lib/cron-auth";
import { dueReminders } from "@/lib/reminders";
import { sendTelegramMessage } from "@/lib/telegram";
import { sendPush } from "@/lib/push";
import { attemptPayout, hasPendingPayout } from "@/lib/payout";
import { settleTimeReached, graceEndsAt } from "@/lib/grace";
import { hasOpenDispute } from "@/lib/disputes";
import {
  buildExtendDeadlineTx,
  buildSettleTx,
  keypairFromEnv,
  signAndExecute,
} from "@/lib/chain";
/**
 * Cron: Telegram reminders, pending payout retries, outage deadline
 * extension, settle expired pledges. Fails closed when CRON_SECRET is
 * unset. Checked hourly by .github/workflows/telegram-reminders.yml
 * (Vercel free tier cron is daily, kept in vercel.json as a backstop);
 * Vercel sends Authorization Bearer CRON_SECRET, manual calls may use
 * x-cron-secret. A reminder is marked sent only after Telegram
 * accepts it, so a failed send retries on the next run.
 * A goal with a pending payout is retried first and never settled to
 * charity by this job while that share is still pending. Settlement
 * also waits out the 48-hour grace period and any open dispute, both
 * enforced on-chain by the contract as well as here.
 */
async function run(req: Request) {
  const auth = checkCronAuth(req);
  if (!auth.ok) return err(auth.error, auth.status);
  const b = req.method === "POST" ? await body(req) : {};
  const state = await getState();
  const now = Date.now();
  const remindersDue: Record<string, unknown>[] = [];
  const remindersFailed: string[] = [];
  for (const reminder of dueReminders(state, now)) {
    for (const channel of reminder.channels) {
      const accepted = channel === "telegram"
        ? await sendTelegramMessage(reminder.user.telegram!.chatId, reminder.text)
        : await sendPush(reminder.user, { title: reminder.title, body: reminder.body, url: reminder.url, tag: reminder.key });
      if (accepted) {
        state.remindersSent.push(`${reminder.key}:${channel}`);
        remindersDue.push({ userId: reminder.user.id, goalId: reminder.goal.id, kind: reminder.kind, channel, sent: true });
      } else {
        remindersFailed.push(`${reminder.key}:${channel}`);
      }
    }
  }
  const settled: string[] = [];
  const extended: string[] = [];
  const payoutRetries: string[] = [];
  const reportOnly = !(env("VERIFIER_SECRET_KEY") || env("DEMO_ACCOUNT_SECRET_KEY"));
  for (const goal of state.goals) {
    if (goal.status !== "active" && goal.status !== "awaiting-signature") continue;
    const user = state.users.find((u) => u.id === goal.userId);
    // Retry earned payouts before any settle decision.
    for (const m of goal.milestones) {
      if (m.status !== "pending-payout" || !m.payoutCheckinId) continue;
      const checkin = state.checkins.find((c) => c.id === m.payoutCheckinId);
      if (!checkin) { payoutRetries.push(`${goal.id}:${m.index}: pending payout has no check-in record`); continue; }
      const result = await attemptPayout(checkin, goal, user);
      payoutRetries.push(`${goal.id}:${m.index}: ${result.state}${result.digest ? ` ${result.digest}` : ""}`);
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
      for (const m of goal.milestones) if (m.status === "open" || m.status === "pending-payout") m.deadline = new Date(Date.parse(m.deadline) + extendMs).toISOString();
      goal.finalDeadline = new Date(newFinalMs).toISOString();
      state.outageExtendedFor.push(goal.id);
      extended.push(label);
    }
    if (now > Date.parse(goal.finalDeadline)) {
      if (!settleTimeReached(goal, now)) {
        settled.push(`${goal.id}: in 48-hour grace until ${graceEndsAt(goal)}, not settled`);
        continue;
      }
      if (hasOpenDispute(state, goal.id)) {
        settled.push(`${goal.id}: dispute open, settlement held for human review`);
        continue;
      }
      if (hasPendingPayout(goal)) {
        settled.push(`${goal.id}: expired but not settled, a passed check-in is pending payout confirmation`);
        continue;
      }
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
  return json({ remindersDue, remindersFailed, extended, settled, payoutRetries, reportOnly, note: reportOnly ? "Report only for settle: no verifier or demo account is configured. Reminders above were sent and accepted." : "Reminders above were sent and accepted; failed sends retry next run." });
}
export async function GET(req: Request) { return run(req); }
export async function POST(req: Request) { return run(req); }

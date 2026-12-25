import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState, uid, type Checkin } from "@/lib/store";
import { configStatus } from "@/lib/config";
import { aiQuestions, practiceQuestions } from "@/lib/ai";
import { milestoneExcerpt } from "@/lib/checkin-helpers";
import { readingGate } from "@/lib/reading-gate";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("checkins", user.id, 30, 3600_000);
  if (limited) return limited;
  const b = await body(req);
  const state = await getState();
  const goal = state.goals.find((g) => g.id === String(b.goalId || "") && g.userId === user.id);
  if (!goal) return err("Goal not found", 404);
  const milestoneIndex = Number(b.milestoneIndex ?? goal.milestones.findIndex((m) => m.status === "open"));
  const milestone = goal.milestones[milestoneIndex];
  if (!milestone) return err("Milestone not found", 404);
  if (milestone.status === "passed") return err("This milestone already passed", 409);
  if (milestone.status === "pending-payout") {
    return json({
      error: "You already passed this check-in. Payout is pending confirmation, so do not redo it. Retry payout instead.",
      code: "pending-payout",
      checkinId: milestone.payoutCheckinId ?? null,
      retryPayoutPath: milestone.payoutCheckinId ? `/api/checkins/${milestone.payoutCheckinId}/retry-payout` : null,
    }, 409);
  }
  const gate = readingGate(goal, milestone);
  if (!gate.ok) return json({ error: gate.message, missingPages: gate.missingPages, skimmedPages: gate.skimmedPages }, 403);
  const recentFail = state.checkins.filter((c) => c.goalId === goal.id && c.milestoneIndex === milestoneIndex && c.status === "failed" && c.retryAt && Date.parse(c.retryAt) > Date.now()).pop();
  if (recentFail) return err(`Wait until ${recentFail.retryAt} to try this check-in again. Reread the part first.`, 429);
  const excerpt = await milestoneExcerpt(goal, milestoneIndex);
  if (!excerpt) return err("Could not load the book text for this milestone. Try again shortly.", 502);
  const c = configStatus();
  let mode: Checkin["mode"] = "practice";
  let questions;
  if (c.gemini) {
    try { questions = await aiQuestions(goal.bookTitle, excerpt); mode = "ai"; }
    catch { return err("The AI check-in is unavailable right now. Nothing was scored. Try again in a few minutes.", 502); }
  } else questions = practiceQuestions(excerpt);
  const checkin: Checkin = { id: uid(), userId: user.id, goalId: goal.id, milestoneIndex, mode, demo: goal.demo, questions, answers: [], hintsUsed: [], status: "open", createdAt: new Date().toISOString() };
  state.checkins.push(checkin);
  await saveState();
  const note =
    mode === "practice"
      ? goal.demo
        ? "Practice mode: AI is not configured, so Lofi is not grading this. These are offline practice questions from the text. In demo mode a pass is recorded on testnet against the demo pledge when one exists, and only counts as passed once that confirms."
        : "Practice mode: AI is not configured, so Lofi is not grading this. These are offline practice questions from the text. A practice pass does not release any share and does not mark a milestone passed."
      : "Lofi the Yeti is your reading companion for this check-in. Your answers are sent to the AI provider to score. On the free tier the provider may use prompts to improve its service, so do not put personal details in answers.";
  return json({ checkin: { id: checkin.id, mode, demo: goal.demo, questions: questions.map((q) => q.q), totalQuestions: questions.length }, aiConfigured: c.gemini, companion: mode === "ai" ? "Lofi the Yeti" : null, note }, 201);
}

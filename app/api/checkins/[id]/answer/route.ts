import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { aiScore, practiceScore } from "@/lib/ai";
import { milestoneExcerpt } from "@/lib/checkin-helpers";
import { attemptPayout } from "@/lib/payout";
import { decorateGoal, mountainState } from "@/lib/lofi";
import { readingGate } from "@/lib/reading-gate";
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const goalIdParam = (await ctx.params).id;
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("checkin-answers", user.id, 120, 3600_000);
  if (limited) return limited;
  const state = await getState();
  const checkin = state.checkins.find((c) => c.id === goalIdParam && c.userId === user.id);
  if (!checkin) return err("Check-in not found", 404);
  if (checkin.status !== "open") return err("This check-in is already finished", 409);
  const goal = state.goals.find((g) => g.id === checkin.goalId && g.userId === user.id);
  if (!goal) return err("Goal not found", 404);
  const milestoneForGate = goal.milestones[checkin.milestoneIndex];
  if (!milestoneForGate) return err("Milestone not found", 404);
  const gate = readingGate(goal, milestoneForGate);
  if (!gate.ok) return json({ error: gate.message, missingPages: gate.missingPages, skimmedPages: gate.skimmedPages }, 403);
  const b = await body(req);
  const idx = checkin.answers.length;
  if (b.hint) {
    if (checkin.hintsUsed.includes(idx)) return err("You already used the hint for this question", 409);
    checkin.hintsUsed.push(idx);
    await saveState();
    return json({ hint: checkin.questions[idx]?.hint ?? "Think about who wanted what." });
  }
  const answer = String(b.answer || "").trim();
  if (answer.length < 10) return err("Write a little more. Short answers cannot show you read it.");
  checkin.answers.push(answer.slice(0, 4000));
  if (checkin.answers.length < checkin.questions.length) {
    await saveState();
    return json({ nextQuestion: checkin.questions[checkin.answers.length].q, answered: checkin.answers.length, totalQuestions: checkin.questions.length });
  }
  const excerpt = await milestoneExcerpt(goal, checkin.milestoneIndex);
  let verdict;
  try {
    verdict = checkin.mode === "ai"
      ? await aiScore(goal.bookTitle, excerpt, checkin.questions.map((q, i) => ({ q: q.q, a: checkin.answers[i] })))
      : practiceScore(checkin.answers, excerpt);
  } catch {
    checkin.answers.pop();
    await saveState();
    return err("Scoring failed just now. That is not a fail. Send that answer again.", 502);
  }
  if (verdict.borderline && !checkin.extraAsked && checkin.questions.length < 5) {
    checkin.extraAsked = true;
    checkin.questions.push({ q: verdict.nextQuestion || "One more: what detail from this part stayed with you, and why?", hint: "Pick one scene and say what changed because of it." });
    await saveState();
    return json({ borderline: true, nextQuestion: checkin.questions[checkin.answers.length].q, answered: checkin.answers.length, totalQuestions: checkin.questions.length, note: "Close call, so one extra question. This is your chance to show the detail." });
  }
  checkin.scorePercent = verdict.percent;
  checkin.reasons = verdict.reasons;
  const milestone = goal.milestones[checkin.milestoneIndex];
  let payout = null;
  if (verdict.pass) {
    // Pending first. Milestone becomes passed and counted as returned
    // only when record_pass confirms with a digest. Practice on a real
    // goal marks nothing passed and pends nothing.
    payout = await attemptPayout(checkin, goal, user);
    checkin.legs = payout.legs ?? checkin.legs;
  } else {
    checkin.status = "failed";
    const waitMs = goal.demo ? 60_000 : 3600_000;
    checkin.retryAt = new Date(Date.now() + waitMs).toISOString();
  }
  await saveState();
  return json({
    checkinId: checkin.id, passed: verdict.pass, percent: verdict.percent, reasons: verdict.reasons, mode: checkin.mode, demo: goal.demo,
    retryAt: checkin.retryAt ?? null, retryNote: verdict.pass ? null : goal.demo ? "Demo mode: retry in 1 minute with fresh questions." : "Retry in 1 hour with fresh questions. Reread the part first.",
    shareMicro: milestone.shareMicro, legs: checkin.legs ?? null, goal: decorateGoal(goal),
    milestoneStatus: milestone.status,
    payoutState: payout?.state ?? null,
    payoutNote: payout?.note ?? null,
    retryPayoutPath: milestone.status === "pending-payout" ? `/api/checkins/${checkin.id}/retry-payout` : null,
    mountain: mountainState(goal),
    onChain: {
      onChain: Boolean(checkin.recordPassDigest),
      digest: checkin.recordPassDigest ?? null,
      explorer: checkin.legs?.recordPassExplorer ?? null,
      pledgeId: goal.onChain.pledgeId ?? null,
      transcriptBlobId: checkin.transcriptBlobId ?? null,
    },
    practiceNote: checkin.mode === "practice" ? (goal.demo ? (checkin.recordPassDigest ? "Practice result in demo mode, recorded on testnet against the demo pledge. Demo test money is fake. Practice is not Lofi grading." : "Practice result in demo mode. Nothing was released on-chain unless a digest is shown. Practice is not Lofi grading.") : "Practice result only. AI is not configured, Lofi is not grading, and no milestone was marked passed or pending payout.") : null,
  });
}

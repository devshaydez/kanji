import { aiScore, practiceScore } from "./ai";
import { milestoneExcerpt } from "./checkin-helpers";
import { decorateGoal, mountainState } from "./lofi";
import { attemptPayout } from "./payout";
import type { Checkin, Goal, User } from "./store";

/**
 * Shared finalisation for typed and voice answers: one scoring rubric,
 * one borderline follow-up rule, one payout path. Voice transcripts
 * land in checkin.answers exactly like typed answers before this runs,
 * so practice rules and pending-payout protection are identical.
 * Returns the API payload, or a borderline marker for one more answer.
 */
export async function finalizeCheckin(
  checkin: Checkin,
  goal: Goal,
  user: User,
): Promise<Record<string, unknown>> {
  const excerpt = await milestoneExcerpt(goal, checkin.milestoneIndex);
  let verdict;
  try {
    verdict =
      checkin.mode === "ai"
        ? await aiScore(
            goal.bookTitle,
            excerpt,
            checkin.questions.map((q, i) => ({ q: q.q, a: checkin.answers[i] })),
          )
        : practiceScore(checkin.answers, excerpt);
  } catch {
    checkin.answers.pop();
    checkin.answerModes?.pop();
    throw new Error("Scoring failed just now. That is not a fail. Send that answer again.");
  }
  if (verdict.borderline && !checkin.extraAsked && checkin.questions.length < 5) {
    checkin.extraAsked = true;
    checkin.questions.push({
      q: verdict.nextQuestion || "One more: what detail from this part stayed with you, and why?",
      hint: "Pick one scene and say what changed because of it.",
      followUp: true,
    });
    return {
      borderline: true,
      nextQuestion: checkin.questions[checkin.answers.length].q,
      answered: checkin.answers.length,
      totalQuestions: checkin.questions.length,
      note: "Close call, so one extra question. This is your chance to show the detail.",
    };
  }
  checkin.scorePercent = verdict.percent;
  checkin.reasons = verdict.reasons;
  const milestone = goal.milestones[checkin.milestoneIndex];
  let payout = null;
  if (verdict.pass) {
    payout = await attemptPayout(checkin, goal, user);
    checkin.legs = payout.legs ?? checkin.legs;
  } else {
    checkin.status = "failed";
    const waitMs = goal.demo ? 60_000 : 3600_000;
    checkin.retryAt = new Date(Date.now() + waitMs).toISOString();
  }
  return {
    checkinId: checkin.id,
    passed: verdict.pass,
    percent: verdict.percent,
    reasons: verdict.reasons,
    mode: checkin.mode,
    demo: goal.demo,
    answerModes: checkin.answerModes ?? checkin.answers.map(() => "text"),
    retryAt: checkin.retryAt ?? null,
    retryNote: verdict.pass
      ? null
      : goal.demo
        ? "Demo mode: retry in 1 minute with fresh questions."
        : "Retry in 1 hour with fresh questions. Reread the part first.",
    disputePath: verdict.pass ? null : `/api/disputes`,
    disputeNote: verdict.pass
      ? null
      : "If this result looks wrong, dispute it during the 48-hour grace period after the final deadline. A person reviews it and settlement is held meanwhile.",
    shareMicro: milestone.shareMicro,
    legs: checkin.legs ?? null,
    goal: decorateGoal(goal),
    milestoneStatus: milestone.status,
    payoutState: payout?.state ?? null,
    payoutNote: payout?.note ?? null,
    retryPayoutPath:
      milestone.status === "pending-payout" ? `/api/checkins/${checkin.id}/retry-payout` : null,
    mountain: mountainState(goal),
    onChain: {
      onChain: Boolean(checkin.recordPassDigest),
      digest: checkin.recordPassDigest ?? null,
      explorer: checkin.legs?.recordPassExplorer ?? null,
      pledgeId: goal.onChain.pledgeId ?? null,
      transcriptBlobId: checkin.transcriptBlobId ?? null,
    },
    practiceNote:
      checkin.mode === "practice"
        ? goal.demo
          ? checkin.recordPassDigest
            ? "Practice result in demo mode, recorded on testnet against the demo pledge. Demo test money is fake. Practice is not Lofi grading."
            : "Practice result in demo mode. Nothing was released on-chain unless a digest is shown. Practice is not Lofi grading."
          : "Practice result only. AI is not configured, Lofi is not grading, and no milestone was marked passed or pending payout."
        : null,
  };
}

import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { finalizeCheckin } from "@/lib/checkin-answer";
import { readingGate } from "@/lib/reading-gate";
export const dynamic = "force-dynamic";
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const checkinId = (await ctx.params).id;
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("checkin-answers", user.id, 120, 3600_000);
  if (limited) return limited;
  const state = await getState();
  const checkin = state.checkins.find((c) => c.id === checkinId && c.userId === user.id);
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
  (checkin.answerModes ??= []).push("text");
  if (checkin.answers.length < checkin.questions.length) {
    await saveState();
    return json({ nextQuestion: checkin.questions[checkin.answers.length].q, answered: checkin.answers.length, totalQuestions: checkin.questions.length });
  }
  try {
    const payload = await finalizeCheckin(checkin, goal, user);
    await saveState();
    return json(payload);
  } catch (e) {
    await saveState();
    return err(e instanceof Error ? e.message : "Scoring failed just now. That is not a fail.", 502);
  }
}

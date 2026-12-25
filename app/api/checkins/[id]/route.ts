import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState } from "@/lib/store";
export const dynamic = "force-dynamic";
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const goalIdParam = (await ctx.params).id;
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const c = state.checkins.find((x) => x.id === goalIdParam && x.userId === user.id);
  if (!c) return err("Check-in not found", 404);
  return json({ checkin: { id: c.id, goalId: c.goalId, milestoneIndex: c.milestoneIndex, mode: c.mode, demo: c.demo, status: c.status, answered: c.answers.length, totalQuestions: c.questions.length, currentQuestion: c.status === "open" ? c.questions[c.answers.length]?.q ?? null : null, scorePercent: c.scorePercent ?? null, reasons: c.reasons ?? null, retryAt: c.retryAt ?? null, legs: c.legs ?? null } });
}

import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState } from "@/lib/store";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  return json({
    goals: state.goals.filter((g) => g.userId === user.id),
    checkins: state.checkins.filter((c) => c.userId === user.id).map((c) => ({ id: c.id, goalId: c.goalId, milestoneIndex: c.milestoneIndex, mode: c.mode, status: c.status, scorePercent: c.scorePercent ?? null, createdAt: c.createdAt, retryAt: c.retryAt ?? null })),
    appeals: state.appeals.filter((a) => a.userId === user.id),
    pageReads: state.pageReads.filter((p) => p.userId === user.id).slice(-200),
  });
}

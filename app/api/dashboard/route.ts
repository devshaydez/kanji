import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState } from "@/lib/store";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const goals = state.goals.filter((g) => g.userId === user.id);
  const active = goals.filter((g) => g.status === "active");
  return json({
    user: { id: user.id, name: user.name, demo: user.demo, streak: user.streak, badges: user.badges },
    totals: {
      lockedMicro: Math.max(0, active.reduce((s, g) => s + g.pledgeMicro - g.returnedMicro, 0)),
      returnedMicro: goals.reduce((s, g) => s + g.returnedMicro, 0),
      charityMicro: goals.reduce((s, g) => s + g.charityMicro, 0),
    },
    goals: goals.map((g) => ({
      ...g,
      progress: { pagesCounted: g.pagesRead.length, totalPages: g.totalPages, percent: Math.round((g.pagesRead.length / g.totalPages) * 100) },
      nextDeadline: g.milestones.find((m) => m.status === "open")?.deadline ?? null,
    })),
  });
}

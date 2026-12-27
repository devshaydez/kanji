import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState } from "@/lib/store";
import { decorateGoal, mountainState, TAGLINE } from "@/lib/lofi";
import { vouchesFor, VOUCH_NOTE } from "@/lib/expeditions";
import { disputeCopy } from "@/lib/disputes";
import { lofiLine } from "@/lib/personality";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const goals = state.goals.filter((g) => g.userId === user.id);
  const active = goals.filter((g) => g.status === "active");
  return json({
    tagline: TAGLINE,
    companion: { name: "Lofi the Yeti", line: lofiLine(user.streak > 1 ? "streak" : "onboarding", user.id) },
    user: { id: user.id, name: user.name, demo: user.demo, streak: user.streak, badges: user.badges },
    totals: {
      lockedMicro: Math.max(0, active.reduce((s, g) => s + g.pledgeMicro - g.returnedMicro, 0)),
      returnedMicro: goals.reduce((s, g) => s + g.returnedMicro, 0),
      charityMicro: goals.reduce((s, g) => s + g.charityMicro, 0),
      pendingPayoutMicro: goals.reduce((s, g) => s + g.milestones.filter((m) => m.status === "pending-payout").reduce((a, m) => a + m.shareMicro, 0), 0),
    },
    goals: goals.map((g) => ({
      ...decorateGoal(g),
      mountain: mountainState(g),
      progress: { pagesCounted: g.pagesRead.length, totalPages: g.totalPages, percent: Math.round((g.pagesRead.length / g.totalPages) * 100) },
      nextDeadline: g.milestones.find((m) => m.status === "open")?.deadline ?? null,
      vouches: vouchesFor(state, g.id).map((v) => ({ id: v.id, expeditionId: v.expeditionId, milestoneIndex: v.milestoneIndex, note: v.note ?? null, at: v.at })),
      vouchNote: VOUCH_NOTE,
      disputes: state.disputes.filter((d) => d.goalId === g.id).map((d) => ({ ...d, copy: disputeCopy(d) })),
    })),
  });
}

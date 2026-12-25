import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState } from "@/lib/store";
import { mountainState, TAGLINE } from "@/lib/lofi";
export const dynamic = "force-dynamic";
/** Data for a shareable completion card. Rendering is the frontend's job. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const goalIdParam = (await ctx.params).id;
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const goal = state.goals.find((g) => g.id === goalIdParam && g.userId === user.id);
  if (!goal) return err("Goal not found", 404);
  return json({
    card: {
      readerName: user.name, bookTitle: goal.bookTitle, status: goal.status, demo: goal.demo,
      pagesCounted: goal.pagesRead.length, totalPages: goal.totalPages,
      milestonesPassed: goal.milestones.filter((m) => m.status === "passed").length,
      milestonesTotal: goal.milestones.length,
      headline: goal.status === "completed" ? `I reached the summit of ${goal.bookTitle} with Lofi` : `I am climbing ${goal.bookTitle} with Lofi`,
      tagline: TAGLINE, mountain: mountainState(goal),
    },
  });
}

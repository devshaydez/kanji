import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { pledgeCoinType } from "@/lib/config";
import { explorerObject } from "@/lib/chain";
export const dynamic = "force-dynamic";
async function ownGoal(id: string) {
  const user = await currentUser();
  if (!user) return { error: err("Sign in first", 401) };
  const state = await getState();
  const goal = state.goals.find((g) => g.id === id && g.userId === user.id);
  if (!goal) return { error: err("Goal not found", 404) };
  return { user, state, goal };
}
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const goalIdParam = (await ctx.params).id;
  const r = await ownGoal(goalIdParam);
  if (r.error) return r.error;
  return json({ goal: r.goal, skimmedPages: r.goal!.skimmedPages });
}
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await ownGoal((await ctx.params).id);
  if (r.error) return r.error;
  const b = await body(req);
  if (typeof b.currentPage === "number") r.goal!.currentPage = Math.min(r.goal!.totalPages, Math.max(1, Math.round(b.currentPage)));
  if (typeof b.bookmark === "number") {
    const set = new Set(r.goal!.bookmarks);
    if (set.has(b.bookmark)) set.delete(b.bookmark); else set.add(b.bookmark);
    r.goal!.bookmarks = [...set].sort((a, c) => a - c);
  }
  if (typeof b.pledgeId === "string" && b.pledgeId.startsWith("0x")) {
    r.goal!.onChain.pledgeId = b.pledgeId;
    r.goal!.onChain.onChain = true;
    r.goal!.onChain.coinType = r.goal!.onChain.coinType || pledgeCoinType();
    r.goal!.onChain.explorer = explorerObject(b.pledgeId);
    if (typeof b.digest === "string") r.goal!.onChain.digest = b.digest;
    r.goal!.status = "active";
    r.goal!.onChain.note = "Pledge is on testnet.";
  }
  await saveState();
  return json({ goal: r.goal });
}

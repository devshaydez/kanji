import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { demoPledgeMist, pledgeCoinType } from "@/lib/config";
import { explorerObject, readPledge } from "@/lib/chain";
import { fetchAndVerifyPledge } from "@/lib/pledge-verify";
import { decorateGoal } from "@/lib/lofi";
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
  return json({ goal: decorateGoal(r.goal!), skimmedPages: r.goal!.skimmedPages });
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
  if (typeof b.pledgeId === "string" && b.pledgeId) {
    // A pledge id is never trusted on its own. The object is read from
    // testnet and must match this goal and this reader exactly, or
    // nothing is attached.
    if (!/^0x[0-9a-fA-F]{64}$/.test(b.pledgeId)) return err("That pledge id is not valid. Nothing was attached.", 400);
    if (r.goal!.onChain.pledgeId && r.goal!.onChain.pledgeId !== b.pledgeId)
      return err("This goal already has a different pledge attached. Nothing was changed.", 409);
    if (r.state!.goals.some((g) => g.id !== r.goal!.id && g.onChain.pledgeId === b.pledgeId))
      return err("That pledge is already attached to another goal. Nothing was attached.", 409);
    if (!r.user!.address) return err("Your account address is not known yet. Sign in again and retry.", 409);
    const coinType = r.goal!.onChain.coinType || pledgeCoinType();
    const verified = await fetchAndVerifyPledge(
      b.pledgeId,
      {
        reader: r.user!.address,
        bookId: r.goal!.bookId,
        totalRaw: r.goal!.demo ? demoPledgeMist() : BigInt(r.goal!.pledgeMicro),
        milestoneCount: r.goal!.milestones.length,
        finalDeadlineMs: Date.parse(r.goal!.finalDeadline),
        coinType,
      },
      readPledge,
    );
    if (!verified.ok) return err(verified.error || "That pledge did not verify. Nothing was attached.", 422);
    r.goal!.onChain.pledgeId = b.pledgeId;
    r.goal!.onChain.onChain = true;
    r.goal!.onChain.coinType = coinType;
    r.goal!.onChain.amountRaw = verified.totalRaw;
    r.goal!.onChain.explorer = explorerObject(b.pledgeId);
    if (typeof b.digest === "string") r.goal!.onChain.digest = b.digest;
    r.goal!.status = "active";
    r.goal!.onChain.note = "Pledge verified on testnet and attached.";
  }
  await saveState();
  return json({ goal: decorateGoal(r.goal!) });
}

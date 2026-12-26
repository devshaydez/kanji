import { randomBytes } from "crypto";
import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState, uid } from "@/lib/store";
import { groupView } from "@/lib/groups";
export const dynamic = "force-dynamic";
/** Creator (or any member) mints a fresh invite code for classmates. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const expeditionId = (await ctx.params).id;
  const state = await getState();
  const club = state.clubs.find((c) => c.id === expeditionId);
  if (!club || club.removed) return err("Expedition not found", 404);
  if (!club.members.includes(user.id)) return err("Only members can invite classmates.", 403);
  const invite = { id: uid(), code: randomBytes(6).toString("hex"), status: "pending" as const, createdBy: user.id, createdAt: new Date().toISOString() };
  club.invites = [...(club.invites ?? []), invite];
  await saveState();
  return json({ invite, expedition: groupView(state, club, user.id), note: "Share this code with classmates. They join with it, then lock their own pledge." }, 201);
}
/** Decline an invite without joining. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const b = await body(req);
  const expeditionId = (await ctx.params).id;
  const state = await getState();
  const club = state.clubs.find((c) => c.id === expeditionId);
  if (!club) return err("Expedition not found", 404);
  const invite = (club.invites ?? []).find((i) => i.code === String(b.inviteCode || "") && i.status === "pending");
  if (invite) { invite.status = "declined"; invite.declinedBy = user.id; await saveState(); }
  return json({ declined: true, note: "No problem. Lofi will be at camp if you change your mind." });
}

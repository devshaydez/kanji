import { json, err, body } from "@/lib/http";
import { currentUser, clearSession } from "@/lib/auth";
import { getState, saveState, storeKind } from "@/lib/store";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await currentUser();
  if (!user) return err("Not signed in", 401);
  const state = await getState();
  return json({ user, goals: state.goals.filter((g) => g.userId === user.id), store: storeKind() });
}
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return err("Not signed in", 401);
  const b = await body(req);
  if (typeof b.name === "string" && b.name.trim()) user.name = b.name.trim().slice(0, 40);
  const s = b.settings as Record<string, unknown> | undefined;
  if (s) {
    for (const k of ["reminders", "leaderboardOptIn", "longerCheckinTime", "darkReader"] as const) if (typeof s[k] === "boolean") user.settings[k] = s[k] as boolean;
    if (typeof s.fontSize === "number") user.settings.fontSize = Math.min(26, Math.max(15, s.fontSize));
  }
  await saveState();
  return json({ user });
}
export async function DELETE() {
  const user = await currentUser();
  if (!user) return err("Not signed in", 401);
  const state = await getState();
  state.users = state.users.filter((u) => u.id !== user.id);
  state.goals = state.goals.filter((g) => g.userId !== user.id);
  state.checkins = state.checkins.filter((c) => c.userId !== user.id);
  state.sessions = state.sessions.filter((s) => s.userId !== user.id);
  state.pageReads = state.pageReads.filter((p) => p.userId !== user.id);
  state.appeals = state.appeals.filter((a) => a.userId !== user.id);
  for (const club of state.clubs) club.members = club.members.filter((m) => m !== user.id);
  await saveState();
  await clearSession();
  return json({ deleted: true, note: "Your Kanji data here is deleted. Anything already recorded on the public test network cannot be deleted by us and stays there." });
}

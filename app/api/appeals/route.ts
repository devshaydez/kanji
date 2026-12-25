import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState, uid } from "@/lib/store";
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const b = await body(req);
  const state = await getState();
  const checkin = state.checkins.find((c) => c.id === String(b.checkinId || "") && c.userId === user.id);
  if (!checkin) return err("Check-in not found", 404);
  const appeal = { id: uid(), userId: user.id, checkinId: checkin.id, note: String(b.note || "").slice(0, 1000), at: new Date().toISOString(), status: "open" };
  state.appeals.push(appeal);
  await saveState();
  return json({ appeal, note: "Appeal recorded for human review. Your retry timer still applies unless the appeal is upheld." }, 201);
}

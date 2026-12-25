import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { saveState } from "@/lib/store";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  return json({ name: user.name, settings: user.settings, demo: user.demo });
}
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const b = await body(req);
  if (typeof b.name === "string" && b.name.trim()) user.name = b.name.trim().slice(0, 40);
  const s = (b.settings ?? b) as Record<string, unknown>;
  for (const k of ["reminders", "leaderboardOptIn", "longerCheckinTime", "darkReader"] as const) if (typeof s[k] === "boolean") user.settings[k] = s[k] as boolean;
  if (typeof s.fontSize === "number") user.settings.fontSize = Math.min(26, Math.max(15, s.fontSize));
  await saveState();
  return json({ name: user.name, settings: user.settings });
}

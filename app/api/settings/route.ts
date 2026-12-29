import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { saveState } from "@/lib/store";
import { normalizeSettings, patchSettings } from "@/lib/settings";
import { telegramConfigured } from "@/lib/telegram";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  user.settings = normalizeSettings(user.settings);
  return json({ name: user.name, settings: user.settings, demo: user.demo, telegram: { configured: telegramConfigured(), connected: !!user.telegram } });
}
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const b = await body(req);
  if (typeof b.name === "string" && b.name.trim()) user.name = b.name.trim().slice(0, 40);
  const s = (b.settings ?? b) as Record<string, unknown>;
  user.settings = patchSettings(user.settings, s);
  await saveState();
  return json({ name: user.name, settings: user.settings });
}

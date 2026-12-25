import { json } from "@/lib/http";
import { getState } from "@/lib/store";
export const dynamic = "force-dynamic";
/** Streaks only. Money is never shown here. Opt-in only. */
export async function GET() {
  const state = await getState();
  const rows = state.users.filter((u) => u.settings.leaderboardOptIn)
    .map((u) => ({ name: u.name, streak: u.streak, badges: u.badges.length }))
    .sort((a, b) => b.streak - a.streak).slice(0, 50);
  return json({ rows, note: "Reading streaks only. Pledge amounts are never shown." });
}

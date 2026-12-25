import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
export const dynamic = "force-dynamic";
const CATALOG = [
  { id: "Finished a book", how: "Count every page of a book." },
  { id: "Summit badge", how: "Pass every milestone in a goal and reach the summit with Lofi." },
  { id: "Finished a pledge", how: "Legacy name for the summit badge." },
];
export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  return json({ earned: user.badges, catalog: CATALOG.map((b) => ({ ...b, earned: user.badges.includes(b.id) })), streak: user.streak });
}

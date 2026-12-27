import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState } from "@/lib/store";
import { talkContext, talkTurn } from "@/lib/talk-reply";
export const dynamic = "force-dynamic";

/** Ask Lofi history plus the reader's pace card. Signed-in only, own data only. */
export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const { pace } = await talkContext(user);
  return json({
    messages: (state.talk ?? []).filter((m) => m.userId === user.id).slice(-50).map(({ role, text, at }) => ({ role, text, at })),
    pace,
    note: "Lofi only talks reading and this app. Your messages go to the AI provider to answer; on the free tier the provider may use prompts to improve its service, so no personal details.",
  });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("talk-user", user.id, 30, 3600_000);
  if (limited) return limited;
  const b = await body(req);
  const message = typeof b.message === "string" ? b.message.trim() : "";
  if (!message) return err("Say something to Lofi first.");
  try {
    const out = await talkTurn(user, message);
    return json(out);
  } catch {
    return err("Lofi could not answer just now. Try again in a moment.", 502);
  }
}

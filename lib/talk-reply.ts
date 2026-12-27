import { aiTalk } from "./ai";
import { BOOKS, estPages } from "./books-data";
import { getState, saveState, type User } from "./store";
import { TALK_CHECKIN_REFUSAL, TALK_DISTRESS, TALK_REFUSAL, TALK_SCOPE_PROMPT, talkCheckinAsk, talkDistress, talkOutOfScope } from "./talk";

export interface PaceCard {
  bookTitle: string;
  pagesCounted: number;
  totalPages: number;
  pagesLeft: number;
  daysLeft: number;
  pagesPerDay: number;
  finishDate: string;
  milestonesPassed: number;
  milestonesTotal: number;
}
export interface SuggestedBook { id: string; title: string; author: string; category: string; approxPages: number }

export async function talkContext(user: User) {
  const state = await getState();
  const goals = state.goals.filter((g) => g.userId === user.id);
  const active = goals.find((g) => g.status === "active" || g.status === "awaiting-signature");
  const materials = state.materials.filter((m) => m.ownerId === user.id && m.status !== "removed");
  let pace: PaceCard | null = null;
  if (active) {
    const pagesCounted = active.pagesRead.length;
    const pagesLeft = Math.max(0, active.totalPages - pagesCounted);
    const daysLeft = Math.max(1, Math.ceil((+new Date(active.goalEnd) - Date.now()) / 86_400_000));
    pace = {
      bookTitle: active.bookTitle,
      pagesCounted,
      totalPages: active.totalPages,
      pagesLeft,
      daysLeft,
      pagesPerDay: Math.ceil(pagesLeft / daysLeft),
      finishDate: active.goalEnd,
      milestonesPassed: active.milestones.filter((m) => m.status === "passed").length,
      milestonesTotal: active.milestones.length,
    };
  }
  const readerContext = [
    `Reader name: ${user.name}. Streak: ${user.streak} days.`,
    active
      ? `Active goal: "${active.bookTitle}", ${active.pagesRead.length} of ${active.totalPages} pages counted, ${pace!.milestonesPassed} of ${pace!.milestonesTotal} checkpoints passed, goal ends ${active.goalEnd.slice(0, 10)}, final deadline ${active.finalDeadline.slice(0, 10)}, pace needed ${pace!.pagesPerDay} pages a day.`
      : "No active goal yet.",
    goals.length ? `Past goals: ${goals.slice(-5).map((g) => `"${g.bookTitle}" (${g.status})`).join(", ")}.` : "",
    materials.length ? `Own uploaded materials: ${materials.map((m) => `"${m.title}" (${m.totalPages} pages)`).join(", ")}.` : "",
    user.settings?.readingGenres?.length ? `Liked genres: ${user.settings.readingGenres.join(", ")}.` : "",
    user.settings?.readingDays?.length ? `Reading days: ${user.settings.readingDays.join(", ")}, about ${user.settings.sessionMinutes} minutes a session.` : "",
  ].filter(Boolean).join("\n");
  const catalogue = BOOKS.map((b) => `- ${b.title} by ${b.author}, ${b.category}, about ${estPages(b)} pages. ${b.blurb}`).join("\n");
  return { pace, readerContext, catalogue };
}

const suggestedFrom = (reply: string): SuggestedBook[] =>
  BOOKS.filter((b) => reply.toLowerCase().includes(b.title.toLowerCase().replace(/^the /, "")) || reply.toLowerCase().includes(b.title.toLowerCase()))
    .slice(0, 3)
    .map((b) => ({ id: b.id, title: b.title, author: b.author, category: b.category, approxPages: estPages(b) }));

/** One Ask Lofi turn: guards first, then Gemini, history saved per reader. */
export async function talkTurn(user: User, message: string) {
  const text = message.trim().slice(0, 2000);
  const state = await getState();
  state.talk ??= [];
  const history = state.talk.filter((m) => m.userId === user.id).slice(-20);
  let reply: string;
  let inScope = true;
  if (talkDistress(text)) {
    reply = TALK_DISTRESS;
  } else if (talkCheckinAsk(text)) {
    reply = TALK_CHECKIN_REFUSAL;
  } else if (talkOutOfScope(text)) {
    reply = TALK_REFUSAL;
    inScope = false;
  } else {
    const { catalogue, readerContext } = await talkContext(user);
    const out = await aiTalk({
      scopePrompt: TALK_SCOPE_PROMPT,
      catalogue,
      readerContext,
      history: history.map((m) => ({ role: m.role, text: m.text })),
      message: text,
    });
    inScope = out.inScope;
    reply = out.inScope ? out.reply : TALK_REFUSAL;
  }
  const at = new Date().toISOString();
  state.talk.push({ userId: user.id, role: "reader", text, at });
  state.talk.push({ userId: user.id, role: "lofi", text: reply, at });
  // Keep each reader's history bounded.
  const mine = state.talk.filter((m) => m.userId === user.id);
  if (mine.length > 100) {
    const drop = new Set(mine.slice(0, mine.length - 100));
    state.talk = state.talk.filter((m) => !drop.has(m));
  }
  await saveState();
  const { pace } = await talkContext(user);
  return { reply, inScope, pace, suggestedBooks: inScope ? suggestedFrom(reply) : [] };
}

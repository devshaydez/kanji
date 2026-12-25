import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { evaluatePage, heartbeatDelta } from "@/lib/rules";
/**
 * Server-timed page counting. The client only reports which page is open,
 * whether it scrolled to the end, and whether the tab is hidden or idle.
 * Active seconds are accumulated here from heartbeat timestamps, capped per
 * heartbeat, so a client cannot claim time it did not spend.
 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const b = await body(req);
  const state = await getState();
  const goal = state.goals.find((g) => g.id === String(b.goalId || "") && g.userId === user.id);
  if (!goal) return err("Goal not found", 404);
  const page = Math.min(goal.totalPages, Math.max(1, Number(b.page || 1)));
  const words = Math.min(2000, Math.max(1, Number(b.words || 450)));
  const now = Date.now();
  let session = state.sessions.find((s) => s.userId === user.id);
  if (!session || session.goalId !== goal.id || session.page !== page) {
    if (session && session.goalId === goal.id && session.page !== page) {
      const prevGoal = goal;
      const ev = evaluatePage({ activeSeconds: session.activeSeconds, words: session.words, scrollEnd: session.scrollEnd });
      if (!ev.counted && !prevGoal.pagesRead.includes(session.page) && !prevGoal.skimmedPages.includes(session.page)) prevGoal.skimmedPages.push(session.page);
    }
    const changes = session && session.goalId === goal.id ? [...session.pageChanges.filter((t) => now - t < 10_000), now] : [now];
    session = { userId: user.id, goalId: goal.id, page, words, startedAt: now, lastHeartbeat: now, activeSeconds: 0, scrollEnd: false, pageChanges: changes };
    state.sessions = state.sessions.filter((s) => s.userId !== user.id);
    state.sessions.push(session);
  } else {
    session.activeSeconds += heartbeatDelta(session.lastHeartbeat, now, { hidden: Boolean(b.hidden), idleSeconds: Number(b.idleSeconds || 0) });
    session.lastHeartbeat = now;
    session.words = words;
  }
  if (b.scrollEnd) session.scrollEnd = true;
  goal.currentPage = page;
  const flips = session.pageChanges.filter((t) => now - t < 10_000).length;
  let result: { counted: boolean; reason: string; threshold: number } | null = null;
  if (b.action === "complete") {
    result = evaluatePage({ activeSeconds: session.activeSeconds, words: session.words, scrollEnd: session.scrollEnd, flipsLast10s: flips, hidden: Boolean(b.hidden) });
    state.pageReads.push({ userId: user.id, goalId: goal.id, page, activeSeconds: Math.round(session.activeSeconds), counted: result.counted, at: new Date(now).toISOString() });
    if (result.counted) {
      if (!goal.pagesRead.includes(page)) goal.pagesRead.push(page);
      goal.skimmedPages = goal.skimmedPages.filter((p) => p !== page);
      const today = new Date(now).toISOString().slice(0, 10);
      if (user.lastReadDay !== today) {
        const yesterday = new Date(now - 86400_000).toISOString().slice(0, 10);
        user.streak = user.lastReadDay === yesterday ? user.streak + 1 : 1;
        user.lastReadDay = today;
      }
      if (goal.pagesRead.length >= goal.totalPages && !user.badges.includes("Finished a book")) user.badges.push("Finished a book");
    } else if (!goal.skimmedPages.includes(page) && !goal.pagesRead.includes(page)) goal.skimmedPages.push(page);
  }
  await saveState();
  return json({ activeSeconds: Math.round(session.activeSeconds), scrollEnd: session.scrollEnd, result, pagesRead: goal.pagesRead.length, skimmedPages: goal.skimmedPages, streak: user.streak });
}

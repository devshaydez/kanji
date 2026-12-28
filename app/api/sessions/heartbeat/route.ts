import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { evaluatePage, heartbeatDelta } from "@/lib/rules";
import { bookById } from "@/lib/books-data";
import { pageWordCount } from "@/lib/books-text";
import { canReadMaterial } from "@/lib/materials";
/**
 * Server-timed page counting. The client only reports which page is open,
 * whether it scrolled to the end, and whether the tab is hidden or idle.
 * Active seconds are accumulated here from heartbeat timestamps, capped per
 * heartbeat, so a client cannot claim time it did not spend. The page word
 * count is derived here from the actual book text; any client-sent word
 * count is ignored, so claiming a one-word page cannot count it instantly.
 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const b = await body(req);
  const state = await getState();
  const goal = state.goals.find((g) => g.id === String(b.goalId || "") && g.userId === user.id);
  if (!goal) return err("Goal not found", 404);
  const page = Number(b.page);
  if (!Number.isInteger(page) || page < 1 || page > goal.totalPages)
    return err(`Page must be between 1 and ${goal.totalPages} for this goal`, 400);
  let words: number;
  if (goal.materialId) {
    const material = state.materials.find((m) => m.id === goal.materialId);
    if (!material || material.status === "removed")
      return err("That material was removed, so reading is closed. Your pledge keeps its normal rules: cancel inside the window, or shares settle after the deadline and grace.", 410);
    if (!canReadMaterial(state, material, user.id))
      return err("That material is no longer shared with you.", 403);
    words = material.pageWords[page - 1] ?? 0;
    if (!words && page > material.totalPages) return err(`Page ${page} does not exist in this material`, 400);
  } else {
    const book = bookById(goal.bookId);
    if (!book) return err("Book not found", 404);
    try {
      const counted = await pageWordCount(book, page);
      if (!counted) return err(`Page ${page} does not exist in this book`, 400);
      words = counted.words;
    } catch {
      return err("Could not load the book text to time this page. Try again shortly.", 502);
    }
  }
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
  // Evaluate on every heartbeat, not only on page turn: the reader counter
  // needs this page's threshold from the first beat, and the page counts
  // the moment time plus scroll-to-end are met while still reading it.
  const alreadyCounted = goal.pagesRead.includes(page);
  const result = evaluatePage({ activeSeconds: session.activeSeconds, words: session.words, scrollEnd: session.scrollEnd, flipsLast10s: flips, hidden: Boolean(b.hidden) });
  if (result.counted && !alreadyCounted) {
    goal.pagesRead.push(page);
    goal.skimmedPages = goal.skimmedPages.filter((p) => p !== page);
    state.pageReads.push({ userId: user.id, goalId: goal.id, page, activeSeconds: Math.round(session.activeSeconds), counted: true, at: new Date(now).toISOString() });
    const today = new Date(now).toISOString().slice(0, 10);
    if (user.lastReadDay !== today) {
      const yesterday = new Date(now - 86400_000).toISOString().slice(0, 10);
      user.streak = user.lastReadDay === yesterday ? user.streak + 1 : 1;
      user.lastReadDay = today;
    }
    if (goal.pagesRead.length >= goal.totalPages && !user.badges.includes("Finished a book")) user.badges.push("Finished a book");
  } else if (b.action === "complete" && !result.counted && !alreadyCounted) {
    state.pageReads.push({ userId: user.id, goalId: goal.id, page, activeSeconds: Math.round(session.activeSeconds), counted: false, at: new Date(now).toISOString() });
    if (!goal.skimmedPages.includes(page)) goal.skimmedPages.push(page);
  }
  const counted = alreadyCounted || result.counted;
  await saveState();
  return json({ activeSeconds: Math.round(session.activeSeconds), scrollEnd: session.scrollEnd, result: { ...result, counted }, threshold: result.threshold, secondsRemaining: counted ? 0 : Math.max(0, Math.ceil(result.threshold - session.activeSeconds)), counted, words, pagesRead: goal.pagesRead.length, pagesReadList: goal.pagesRead, skimmedPages: goal.skimmedPages, streak: user.streak });
}

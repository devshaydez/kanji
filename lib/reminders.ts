import { reminderCopy } from "./lofi";
import { normalizeSettings } from "./settings";
import type { Goal, State, User } from "./store";
import { appUrl } from "./telegram";

export interface DueReminder {
  key: string;
  user: User;
  goal: Goal;
  kind: "pending-payout" | "missed-day" | "due-soon" | "missed-reading-day";
  text: string;
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The reader's local calendar parts, in their saved timezone. */
export function localParts(now: number, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short",
  }).formatToParts(new Date(now));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    weekday: get("weekday"),
    time: `${get("hour")}:${get("minute")}`,
  };
}

export function localDateOf(at: string, timezone: string) {
  return localParts(Date.parse(at), timezone).date;
}

const bookLink = (goal: Goal) =>
  goal.materialId ? `${appUrl()}/materials` : `${appUrl()}/books/${goal.bookId}/read`;

/**
 * Lofi's voice, no shaming, a link back to the book. Never book text,
 * notes or check-in answers: only the title the reader chose.
 */
export function reminderText(kind: DueReminder["kind"], goal: Goal, user: User) {
  const link = bookLink(goal);
  if (kind === "missed-reading-day") {
    return `Psst. It's a reading day, and I saved you a warm spot by ${goal.bookTitle}. A few pages is plenty. ${link}\n\nSend /stop to turn these off.`;
  }
  const copy = reminderCopy({
    seed: user.id,
    bookTitle: goal.bookTitle,
    overdue: kind === "missed-day",
    pendingPayout: kind === "pending-payout",
  });
  return `${copy.title}\n${copy.message}\n${link}\n\nSend /stop to turn these off.`;
}

/**
 * Everything due right now for connected readers. A reminder leaves
 * this list only when the caller marks its key sent after Telegram
 * accepts the message, so failures retry on the next hourly run.
 */
export function dueReminders(state: State, now = Date.now()): DueReminder[] {
  const due: DueReminder[] = [];
  const sent = new Set(state.remindersSent);
  for (const user of state.users) {
    const settings = normalizeSettings(user.settings);
    if (!user.telegram || !settings.reminders) continue;
    const local = localParts(now, settings.timezone);
    const goals = state.goals.filter(
      (g) => g.userId === user.id && (g.status === "active" || g.status === "awaiting-signature"),
    );
    for (const goal of goals) {
      for (const m of goal.milestones) {
        if (m.status !== "open" && m.status !== "pending-payout") continue;
        const msLeft = Date.parse(m.deadline) - now;
        const overdue = msLeft <= 0;
        if (!overdue && msLeft >= 48 * 3600_000) continue;
        const kind = m.status === "pending-payout" ? "pending-payout" : overdue ? "missed-day" : "due-soon";
        if (kind === "due-soon" && !settings.reminderKinds.deadlineSoon) continue;
        if (kind !== "due-soon" && !settings.reminderKinds.milestoneDue) continue;
        const key = `${goal.id}:${m.index}:${m.status}:${local.date}`;
        if (sent.has(key)) continue;
        due.push({ key, user, goal, kind, text: reminderText(kind, goal, user) });
      }
    }
    // Missed reading day: their reading day, reminder time passed,
    // no page counted today in their timezone. One a day, max.
    if (
      settings.reminderKinds.readingDay &&
      settings.readingDays.includes(local.weekday) &&
      local.time >= settings.reminderTime &&
      goals.length
    ) {
      const key = `missed-reading-day:${user.id}:${local.date}`;
      const countedToday = state.pageReads.some(
        (r) => r.userId === user.id && r.counted && localDateOf(r.at, settings.timezone) === local.date,
      );
      if (!sent.has(key) && !countedToday) {
        const goal = [...goals].sort((a, b) => Date.parse(a.goalEnd) - Date.parse(b.goalEnd))[0];
        due.push({ key, user, goal, kind: "missed-reading-day", text: reminderText("missed-reading-day", goal, user) });
      }
    }
  }
  return due;
}

export { DAY_NAMES };

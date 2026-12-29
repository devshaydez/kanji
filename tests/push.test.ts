import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultSettings } from "../lib/settings";
import type { Goal, State, User } from "../lib/store";
import { removeSubscription, saveSubscription, sendPush, validSubscription } from "../lib/push";
import { dueReminders } from "../lib/reminders";

const sub = { endpoint: "https://push.example/sub1", keys: { p256dh: "key", auth: "auth" }, createdAt: "2026-12-29T00:00:00Z" };
const user = (over: Partial<User> = {}): User => ({
  id: "u1", name: "Shay", demo: false, auth: "google", createdAt: "2026-12-01T00:00:00Z",
  streak: 0, badges: [], pushSubscriptions: [sub],
  settings: { ...defaultSettings(), readingDays: ["Tue"], reminderTime: "19:00", timezone: "Africa/Lagos" },
  ...over,
});
const goal: Goal = {
  id: "g1", userId: "u1", bookId: "yellow-wallpaper", bookTitle: "The Yellow Wallpaper",
  totalPages: 14, pledgeMicro: 5_000_000,
  milestones: [{ index: 0, startPage: 1, endPage: 7, deadline: "2027-01-05T00:00:00Z", shareMicro: 2_500_000, status: "open" }],
  createdAt: "2026-12-28T00:00:00Z", goalEnd: "2027-01-05T00:00:00Z", finalDeadline: "2027-01-08T00:00:00Z",
  status: "active", demo: false, onChain: { note: "" }, returnedMicro: 0, charityMicro: 0,
  pagesRead: [], skimmedPages: [], bookmarks: [], currentPage: 1,
};
const state = (over: Partial<State> = {}): State => ({
  users: [user()], goals: [goal], sessions: [], pageReads: [], checkins: [], appeals: [],
  clubs: [], disputes: [], vouches: [], journal: [], materials: [], reports: [], audit: [],
  remindersSent: [], outageExtendedFor: [], telegramLinkTokens: [], talk: [], ...over,
});
const TUE_EVENING_LAGOS = Date.parse("2026-12-29T19:00:00Z");
afterEach(() => vi.unstubAllEnvs());

describe("web push", () => {
  it("validates subscriptions and off removes them", () => {
    expect(validSubscription(sub)?.endpoint).toBe(sub.endpoint);
    expect(validSubscription({ endpoint: "http://x", keys: sub.keys })).toBeNull();
    expect(validSubscription({ endpoint: sub.endpoint })).toBeNull();
    const u = user({ pushSubscriptions: [] });
    saveSubscription(u, sub); saveSubscription(u, sub);
    expect(u.pushSubscriptions).toHaveLength(1);
    removeSubscription(u, sub.endpoint);
    expect(u.pushSubscriptions).toEqual([]);
  });

  it("send true only on acceptance, gone subscriptions pruned", async () => {
    vi.stubEnv("VAPID_PRIVATE_KEY", "private");
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "public");
    const payload = { title: "Lofi", body: "warm spot", url: "/books/yellow-wallpaper/read", tag: "t" };
    expect(await sendPush(user(), payload, async () => ({}))).toBe(true);
    const gone = user();
    expect(await sendPush(gone, payload, async () => { throw Object.assign(new Error("gone"), { statusCode: 410 }); })).toBe(false);
    expect(gone.pushSubscriptions).toEqual([]);
    const flaky = user();
    expect(await sendPush(flaky, payload, async () => { throw new Error("down"); })).toBe(false);
    expect(flaky.pushSubscriptions).toHaveLength(1);
  });

  it("missed reading day reaches push-only readers, tap opens book, max one a day", () => {
    const due = dueReminders(state(), TUE_EVENING_LAGOS);
    expect(due).toHaveLength(1);
    expect(due[0].channels).toEqual(["push"]);
    expect(due[0].url).toBe("/books/yellow-wallpaper/read");
    expect(due[0].body).toContain("warm spot");
    expect(due[0].body).not.toContain("/stop");
    const sent = state({ remindersSent: [`${due[0].key}:push`] });
    expect(dueReminders(sent, TUE_EVENING_LAGOS)).toEqual([]);
  });

  it("Telegram keeps working when push is off, even with the legacy flag false", () => {
    const telegramOnly = user({
      pushSubscriptions: [],
      telegram: { chatId: "42", connectedAt: "2026-12-29T00:00:00Z" },
      settings: { ...defaultSettings(), reminders: false, readingDays: ["Tue"], reminderTime: "19:00", timezone: "Africa/Lagos" },
    });
    const due = dueReminders(state({ users: [telegramOnly] }), TUE_EVENING_LAGOS);
    expect(due).toHaveLength(1);
    expect(due[0].channels).toEqual(["telegram"]);
  });

  it("Settings switch reflects this device subscription, not the account flag", async () => {
    const { readFileSync } = await import("node:fs");
    const page = readFileSync("app/settings/page.tsx", "utf8");
    expect(page).toContain("hasPushSubscription");
    expect(page).toContain('row("Reminders", pushOn');
    expect(page).not.toContain("reminders: false");
  });
});

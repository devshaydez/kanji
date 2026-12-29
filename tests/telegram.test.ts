import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultSettings, normalizeSettings, patchSettings } from "../lib/settings";
import type { Goal, State, User } from "../lib/store";
import { consumeTelegramLink, createTelegramLink, disconnectTelegramChat, sendTelegramMessage, sendTelegramTest } from "../lib/telegram";
import { dueReminders, localParts } from "../lib/reminders";

const user = (over: Partial<User> = {}): User => ({
  id: "u1", name: "Shay", demo: false, auth: "google", createdAt: "2026-12-01T00:00:00Z",
  streak: 0, badges: [], telegram: { chatId: "42", connectedAt: "2026-12-01T00:00:00Z" },
  settings: { ...defaultSettings(), readingDays: ["Tue"], reminderTime: "19:00", timezone: "Africa/Lagos" },
  ...over,
});
const goal = (over: Partial<Goal> = {}): Goal => ({
  id: "g1", userId: "u1", bookId: "yellow-wallpaper", bookTitle: "The Yellow Wallpaper",
  totalPages: 14, pledgeMicro: 5_000_000,
  milestones: [{ index: 0, startPage: 1, endPage: 7, deadline: "2027-01-05T00:00:00Z", shareMicro: 2_500_000, status: "open" }],
  createdAt: "2026-12-28T00:00:00Z", goalEnd: "2027-01-05T00:00:00Z", finalDeadline: "2027-01-08T00:00:00Z",
  status: "active", demo: false, onChain: { note: "" }, returnedMicro: 0, charityMicro: 0,
  pagesRead: [], skimmedPages: [], bookmarks: [], currentPage: 1, ...over,
});
const state = (over: Partial<State> = {}): State => ({
  users: [user()], goals: [goal()], sessions: [], pageReads: [], checkins: [], appeals: [],
  clubs: [], disputes: [], vouches: [], journal: [], materials: [], reports: [], audit: [],
  remindersSent: [], outageExtendedFor: [], telegramLinkTokens: [], talk: [], ...over,
});
// Tue 29 Dec 2026, 20:00 Lagos = 19:00 UTC.
const TUE_EVENING_LAGOS = Date.parse("2026-12-29T19:00:00Z");

afterEach(() => vi.unstubAllEnvs());

describe("telegram connect link", () => {
  it("stores only the hash, ties the chat once, and rejects reuse", () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-token");
    vi.stubEnv("TELEGRAM_BOT_USERNAME", "kanji_lofi_bot");
    const s = state({ users: [user({ telegram: undefined })] });
    const link = createTelegramLink(s, s.users[0])!;
    const token = new URL(link).searchParams.get("start")!;
    expect(link).toContain("https://t.me/kanji_lofi_bot?start=");
    expect(JSON.stringify(s.telegramLinkTokens)).not.toContain(token);
    expect(consumeTelegramLink(s, token, "99")?.id).toBe("u1");
    expect(s.users[0].telegram?.chatId).toBe("99");
    expect(consumeTelegramLink(s, token, "100")).toBeNull();
  });

  it("expires and /stop disconnects", () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-token");
    vi.stubEnv("TELEGRAM_BOT_USERNAME", "kanji_lofi_bot");
    const s = state({ users: [user({ telegram: undefined })] });
    const token = new URL(createTelegramLink(s, s.users[0], 0)!).searchParams.get("start")!;
    expect(consumeTelegramLink(s, token, "99", 31 * 60_000)).toBeNull();
    s.users[0].telegram = { chatId: "99", connectedAt: "2026-12-29T00:00:00Z" };
    expect(disconnectTelegramChat(s, "99")?.id).toBe("u1");
    expect(s.users[0].telegram).toBeUndefined();
  });

  it("test message goes only to the connected chat, plain refusal when not connected", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-token");
    let body = "";
    const ok = async (_url: string, init: RequestInit) => { body = String(init.body); return { ok: true, json: async () => ({ ok: true }) }; };
    expect(await sendTelegramTest(user(), ok as never)).toBe(true);
    expect(body).toContain('"chat_id":"42"');
    expect(body).toContain("Test nudge received");
    expect(await sendTelegramTest(user({ telegram: undefined }), ok as never)).toBe(false);
  });

  it("send is true only when Telegram accepts", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-token");
    const ok = async () => ({ ok: true, json: async () => ({ ok: true }) });
    const refused = async () => ({ ok: true, json: async () => ({ ok: false }) });
    const down = async () => { throw new Error("down"); };
    expect(await sendTelegramMessage("42", "hi", ok as never)).toBe(true);
    expect(await sendTelegramMessage("42", "hi", refused as never)).toBe(false);
    expect(await sendTelegramMessage("42", "hi", down as never)).toBe(false);
  });
});

describe("reminder engine", () => {
  it("missed reading day in local time, one a day, link back, no book text", () => {
    expect(localParts(TUE_EVENING_LAGOS, "Africa/Lagos")).toEqual({ date: "2026-12-29", weekday: "Tue", time: "20:00" });
    const due = dueReminders(state(), TUE_EVENING_LAGOS);
    expect(due.map((d) => d.kind)).toEqual(["missed-reading-day"]);
    expect(due[0].text).toContain("https://kanji-yeti.vercel.app/books/yellow-wallpaper/read");
    expect(due[0].text).toContain("/stop");
    const sent = state({ remindersSent: [`${due[0].key}:telegram`] });
    expect(dueReminders(sent, TUE_EVENING_LAGOS)).toEqual([]);
  });

  it("a page counted today local time stops the missed-day nudge", () => {
    const s = state({ pageReads: [{ userId: "u1", goalId: "g1", page: 1, activeSeconds: 60, counted: true, at: "2026-12-29T10:00:00Z" }] });
    expect(dueReminders(s, TUE_EVENING_LAGOS)).toEqual([]);
  });

  it("before reminder time or on a non-reading day, nothing is due", () => {
    expect(dueReminders(state(), Date.parse("2026-12-29T12:00:00Z"))).toEqual([]);
    const wed = state({ users: [user({ settings: { ...defaultSettings(), readingDays: ["Wed"], reminderTime: "19:00", timezone: "Africa/Lagos" } })] });
    expect(dueReminders(wed, TUE_EVENING_LAGOS)).toEqual([]);
  });

  it("existing due milestone reminder still fires, unconnected readers get nothing", () => {
    const soon = goal({ milestones: [{ index: 0, startPage: 1, endPage: 7, deadline: "2026-12-30T19:00:00Z", shareMicro: 2_500_000, status: "open" }] });
    const kinds = dueReminders(state({ goals: [soon] }), TUE_EVENING_LAGOS).map((d) => d.kind);
    expect(kinds).toContain("due-soon");
    const unconnected = state({ users: [user({ telegram: undefined })], goals: [soon] });
    expect(dueReminders(unconnected, TUE_EVENING_LAGOS)).toEqual([]);
  });

  it("timezone setting validates", () => {
    expect(normalizeSettings({ timezone: "Africa/Lagos" } as never).timezone).toBe("Africa/Lagos");
    expect(normalizeSettings({ timezone: "Not/AZone" } as never).timezone).toBe("UTC");
    expect(patchSettings(null, { timezone: "Europe/London" }).timezone).toBe("Europe/London");
  });
});

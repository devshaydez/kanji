import { randomUUID } from "crypto";
import { defaultSettings, normalizeSettings, type UserSettings } from "./settings";
export const uid = () => randomUUID();
export interface User { id: string; name: string; address?: string; demo: boolean; auth: string; createdAt: string; streak: number; lastReadDay?: string; badges: string[]; settings: UserSettings; telegram?: { chatId: string; connectedAt: string }; pushSubscriptions?: PushSubscriptionRecord[] }
export interface PushSubscriptionRecord { endpoint: string; keys: { p256dh: string; auth: string }; createdAt: string }
export interface TelegramLinkToken { tokenHash: string; userId: string; expiresAt: string }
export interface Milestone { index: number; startPage: number; endPage: number; deadline: string; shareMicro: number; status: string; passedAt?: string; payoutCheckinId?: string; payoutPendingSince?: string; payoutDigest?: string; payoutAttempts?: number; payoutError?: string }
export interface GoalOnChain {
  /** True only when a pledge object exists on testnet. */
  onChain?: boolean;
  pledgeId?: string;
  /** create_pledge transaction digest. */
  digest?: string;
  explorer?: string;
  /** Coin type the pledge was created in. Needed for later calls. */
  coinType?: string;
  /** Pledge size in raw coin units, as a string. */
  amountRaw?: string;
  cancelDigest?: string;
  settleDigest?: string;
  badgeId?: string;
  badgeDigest?: string;
  note: string;
}
export interface Goal { id: string; userId: string; bookId: string; bookTitle: string; totalPages: number; pledgeMicro: number; milestones: Milestone[]; createdAt: string; goalEnd: string; finalDeadline: string; status: string; demo: boolean; judgePreview?: boolean; onChain: GoalOnChain; returnedMicro: number; charityMicro: number; pagesRead: number[]; skimmedPages: number[]; bookmarks: number[]; currentPage: number; createdIp?: string; expeditionId?: string; materialId?: string }
export interface ReadingSession { userId: string; goalId: string; page: number; words: number; startedAt: number; lastHeartbeat: number; activeSeconds: number; scrollEnd: boolean; pageChanges: number[] }
export interface Checkin { id: string; userId: string; goalId: string; milestoneIndex: number; mode: "ai" | "practice"; demo: boolean; questions: { q: string; hint: string; followUp?: boolean }[]; answers: string[]; answerModes?: ("text" | "voice")[]; hintsUsed: number[]; status: string; scorePercent?: number; reasons?: string[]; createdAt: string; retryAt?: string; transcriptHash?: string; transcriptBlobId?: string; recordPassDigest?: string; payoutAttempts?: number; payoutError?: string; legs?: Record<string, string>; extraAsked?: boolean }
export interface Dispute { id: string; userId: string; goalId: string; milestoneIndex: number; checkinId?: string; reason: string; status: "open" | "under-review" | "resolved-upheld" | "resolved-rejected"; createdAt: string; resolvedAt?: string; resolutionNote?: string; onChain: { onChain: boolean; digest?: string; explorer?: string; resolveDigest?: string; resolveExplorer?: string; note: string } }
export interface Vouch { id: string; expeditionId: string; fromUserId: string; toUserId: string; goalId: string; milestoneIndex: number; checkinId?: string; note?: string; at: string }
export interface JournalNote { id: string; userId: string; title: string; blobId: string; endEpoch?: number; readerAddress: string; createdAt: string; updatedAt: string }
export interface ClubSchedule { pagesPerSession: number; days: string[]; endDate: string; milestoneCount: number }
export interface ClubInvite { id: string; code: string; status: "pending" | "accepted" | "declined"; createdBy: string; createdAt: string; acceptedBy?: string; declinedBy?: string }
export interface Club { id: string; name: string; bookId: string; members: string[]; note: string; ownerId?: string; inviteCode?: string; cap?: number; createdAt?: string; materialId?: string; schedule?: ClubSchedule; pledgeDollars?: number; invites?: ClubInvite[]; removed?: boolean }
export interface Material { id: string; ownerId: string; ownerAddress: string; title: string; format: string; filename: string; sizeBytes: number; sha256: string; blobId: string; endEpoch?: number; accessObjectId?: string; accessDigest?: string; accessExplorer?: string; totalPages: number; totalWords: number; pageWords: number[]; ocr: boolean; ocrNote?: string; warnings: string[]; status: "active" | "reported" | "removed"; reportCount: number; rightsConfirmedAt: string; memberUserIds: string[]; sharedExpeditionIds: string[]; createdAt: string; removedAt?: string; removedBy?: string }
export interface MaterialReport { id: string; materialId?: string; expeditionId?: string; reporterId: string; reason: string; status: "open" | "actioned" | "dismissed"; createdAt: string; resolvedAt?: string; resolvedBy?: string }
export interface AuditEntry { id: string; actor: string; action: string; target: string; note: string; at: string }
export interface TalkMessage { userId: string; role: "reader" | "lofi"; text: string; at: string }
export interface State { talk?: TalkMessage[]; users: User[]; goals: Goal[]; sessions: ReadingSession[]; pageReads: { userId: string; goalId: string; page: number; activeSeconds: number; counted: boolean; at: string }[]; checkins: Checkin[]; appeals: { id: string; userId: string; checkinId: string; note: string; at: string; status: string }[]; clubs: Club[]; disputes: Dispute[]; vouches: Vouch[]; journal: JournalNote[]; materials: Material[]; reports: MaterialReport[]; audit: AuditEntry[]; remindersSent: string[]; outageExtendedFor: string[]; telegramLinkTokens?: TelegramLinkToken[] }
const seed = (): State => ({ talk: [], users: [], goals: [], sessions: [], pageReads: [], checkins: [], appeals: [], disputes: [], vouches: [], journal: [], materials: [], reports: [], audit: [], remindersSent: [], outageExtendedFor: [], telegramLinkTokens: [], clubs: [
  { id: "club-alice", name: "Wonderland Yeti expedition", bookId: "alice", members: [], note: "Short book, daily check-ins, gentle pace." },
  { id: "club-austen", name: "Austen Yeti expedition", bookId: "pride-and-prejudice", members: [], note: "Four milestones, one discussion each." },
  { id: "club-short", name: "Short books Yeti expedition", bookId: "yellow-wallpaper", members: [], note: "For a first finished book this month." },
]});
const g = globalThis as unknown as { __kanjiState?: State; __kanjiLoaded?: Promise<void>; __kanjiStoreOk?: boolean; __kanjiSaveQueue?: Promise<void>; __kanjiLoadedAt?: number };
if (!g.__kanjiState) g.__kanjiState = seed();
/** Actual store in use. Postgres only once a load has succeeded. */
export const storeKind = () => (process.env.DATABASE_URL && g.__kanjiStoreOk ? "postgres" : process.env.DATABASE_URL ? "postgres-unverified" : "memory");
async function pgStore() {
  const { Pool } = await import("pg");
  const { createPgStateStore, pgSslOptions } = await import("./pg-store");
  const connectionString = process.env.DATABASE_URL!;
  const pool = new Pool({ connectionString, max: 2, ssl: pgSslOptions(connectionString) });
  return { pool, store: createPgStateStore<State>(pool as never) };
}
/**
 * Data layer. With DATABASE_URL set, state persists to Postgres
 * (kanji_app_state snapshot row via lib/pg-store.ts; normalized tables
 * are in db/schema.sql). A failed load is retried on the next request
 * instead of being cached forever, saves are serialized, and health
 * only claims Postgres after a load has actually succeeded. Without
 * DATABASE_URL an in-memory store is used and labelled as such.
 */
export async function getState(): Promise<State> {
  // Serverless instances each cache a snapshot; without periodic reload
  // a stale instance can overwrite newer users and goals on save.
  // Reload at most every 1.5s per instance, at request start.
  if (process.env.DATABASE_URL && g.__kanjiLoaded && Date.now() - (g.__kanjiLoadedAt ?? 0) > 250) {
    g.__kanjiLoaded = undefined;
  }
  if (process.env.DATABASE_URL && !g.__kanjiLoaded) {
    g.__kanjiLoaded = (async () => {
      const { pool, store } = await pgStore();
      try {
        const loaded = await store.load();
        if (loaded) {
          // Back-fill arrays added after the snapshot was first written.
          loaded.talk ??= [];
          loaded.disputes ??= [];
          loaded.vouches ??= [];
          loaded.journal ??= [];
          loaded.materials ??= [];
          loaded.reports ??= [];
          loaded.audit ??= [];
          loaded.telegramLinkTokens ??= [];
          loaded.clubs ??= seed().clubs;
          for (const user of loaded.users ?? []) user.settings = normalizeSettings(user.settings);
          g.__kanjiState = loaded;
        }
        g.__kanjiStoreOk = true;
        g.__kanjiLoadedAt = Date.now();
      } finally { await pool.end(); }
    })().catch((e) => { g.__kanjiLoaded = undefined; g.__kanjiStoreOk = false; throw e; });
  }
  if (g.__kanjiLoaded) await g.__kanjiLoaded;
  return g.__kanjiState!;
}
/**
 * Force a fresh snapshot load. Serverless instances cache state, so a
 * user created on one instance can be missing on another; auth calls
 * this once when a valid session user is not found locally.
 */
export async function reloadState(): Promise<State> {
  if (!process.env.DATABASE_URL) return getState();
  g.__kanjiLoaded = undefined;
  return getState();
}
export async function saveState(): Promise<void> {
  if (!process.env.DATABASE_URL) return;
  // Save the in-memory state the caller just mutated. Reloading here
  // would replace it with the pre-mutation snapshot and lose the write.
  const run = async () => {
    const { pool, store } = await pgStore();
    try { await store.save(g.__kanjiState!); g.__kanjiStoreOk = true; g.__kanjiLoadedAt = Date.now(); }
    finally { await pool.end(); }
  };
  g.__kanjiSaveQueue = (g.__kanjiSaveQueue ?? Promise.resolve()).then(run, run);
  await g.__kanjiSaveQueue;
}
export function newUser(name: string, demo: boolean, auth: string, address?: string): User {
  return { id: uid(), name, demo, auth, address, createdAt: new Date().toISOString(), streak: 0, badges: [], settings: defaultSettings() };
}

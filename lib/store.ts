import { randomUUID } from "crypto";
export const uid = () => randomUUID();
export interface User { id: string; name: string; address?: string; demo: boolean; auth: string; createdAt: string; streak: number; lastReadDay?: string; badges: string[]; settings: { reminders: boolean; leaderboardOptIn: boolean; longerCheckinTime: boolean; darkReader: boolean; fontSize: number } }
export interface Milestone { index: number; startPage: number; endPage: number; deadline: string; shareMicro: number; status: string; passedAt?: string }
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
export interface Goal { id: string; userId: string; bookId: string; bookTitle: string; totalPages: number; pledgeMicro: number; milestones: Milestone[]; createdAt: string; goalEnd: string; finalDeadline: string; status: string; demo: boolean; onChain: GoalOnChain; returnedMicro: number; charityMicro: number; pagesRead: number[]; skimmedPages: number[]; bookmarks: number[]; currentPage: number }
export interface ReadingSession { userId: string; goalId: string; page: number; words: number; startedAt: number; lastHeartbeat: number; activeSeconds: number; scrollEnd: boolean; pageChanges: number[] }
export interface Checkin { id: string; userId: string; goalId: string; milestoneIndex: number; mode: "ai" | "practice"; demo: boolean; questions: { q: string; hint: string }[]; answers: string[]; hintsUsed: number[]; status: string; scorePercent?: number; reasons?: string[]; createdAt: string; retryAt?: string; transcriptHash?: string; transcriptBlobId?: string; recordPassDigest?: string; legs?: Record<string, string>; extraAsked?: boolean }
export interface State { users: User[]; goals: Goal[]; sessions: ReadingSession[]; pageReads: { userId: string; goalId: string; page: number; activeSeconds: number; counted: boolean; at: string }[]; checkins: Checkin[]; appeals: { id: string; userId: string; checkinId: string; note: string; at: string; status: string }[]; clubs: { id: string; name: string; bookId: string; members: string[]; note: string }[]; remindersSent: string[]; outageExtendedFor: string[] }
const seed = (): State => ({ users: [], goals: [], sessions: [], pageReads: [], checkins: [], appeals: [], remindersSent: [], outageExtendedFor: [], clubs: [
  { id: "club-alice", name: "Wonderland in a week", bookId: "alice", members: [], note: "Short book, daily check-ins, gentle pace." },
  { id: "club-austen", name: "Austen together", bookId: "pride-and-prejudice", members: [], note: "Four milestones, one discussion each." },
  { id: "club-short", name: "Short books, real finishes", bookId: "yellow-wallpaper", members: [], note: "For a first finished book this month." },
]});
const g = globalThis as unknown as { __kanjiState?: State; __kanjiLoaded?: Promise<void> };
if (!g.__kanjiState) g.__kanjiState = seed();
export const storeKind = () => (process.env.DATABASE_URL ? "postgres" : "memory");
async function pg() { const { Pool } = await import("pg"); return new Pool({ connectionString: process.env.DATABASE_URL, max: 2 }); }
/**
 * Data layer. With DATABASE_URL set, state is persisted to Postgres
 * (kanji_app_state snapshot row; normalized tables are in db/schema.sql for
 * reporting and migration). Without it, an in-memory store is used and the
 * API labels it as such. It never claims Postgres when absent.
 */
export async function getState(): Promise<State> {
  if (process.env.DATABASE_URL && !g.__kanjiLoaded) {
    g.__kanjiLoaded = (async () => {
      const pool = await pg();
      try {
        await pool.query("create table if not exists kanji_app_state (id text primary key, data jsonb not null, updated_at timestamptz default now())");
        const r = await pool.query("select data from kanji_app_state where id='main'");
        if (r.rows[0]?.data) g.__kanjiState = r.rows[0].data as State;
      } finally { await pool.end(); }
    })();
  }
  if (g.__kanjiLoaded) await g.__kanjiLoaded;
  return g.__kanjiState!;
}
export async function saveState(): Promise<void> {
  if (!process.env.DATABASE_URL) return;
  const pool = await pg();
  try {
    await pool.query("create table if not exists kanji_app_state (id text primary key, data jsonb not null, updated_at timestamptz default now())");
    await pool.query("insert into kanji_app_state(id,data) values('main',$1) on conflict(id) do update set data=excluded.data, updated_at=now()", [JSON.stringify(g.__kanjiState)]);
  } finally { await pool.end(); }
}
export function newUser(name: string, demo: boolean, auth: string, address?: string): User {
  return { id: uid(), name, demo, auth, address, createdAt: new Date().toISOString(), streak: 0, badges: [], settings: { reminders: true, leaderboardOptIn: false, longerCheckinTime: false, darkReader: false, fontSize: 19 } };
}

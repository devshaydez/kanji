/**
 * Postgres persistence for app state: one snapshot row in
 * kanji_app_state, created on first use. Normalized reporting tables
 * are in db/schema.sql. The pool is injectable so tests can prove the
 * round trip with a fake pool; production passes a real pg Pool.
 */
export interface PoolLike {
  query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

const CREATE =
  "create table if not exists kanji_app_state (id text primary key, data jsonb not null, updated_at timestamptz default now())";

export function createPgStateStore<T>(pool: PoolLike) {
  let ensured: Promise<void> | null = null;
  const ensure = () => (ensured ??= pool.query(CREATE).then(() => undefined));
  return {
    async load(): Promise<T | null> {
      await ensure();
      const r = await pool.query("select data from kanji_app_state where id='main'");
      const data = r.rows[0]?.data;
      return data ? (data as T) : null;
    },
    async save(state: T): Promise<void> {
      await ensure();
      await pool.query(
        "insert into kanji_app_state(id,data) values('main',$1) on conflict(id) do update set data=excluded.data, updated_at=now()",
        [JSON.stringify(state)],
      );
    },
  };
}

/** SSL options for hosted Postgres (Supabase and friends). */
export function pgSslOptions(connectionString: string) {
  const needsSsl =
    /sslmode=(require|verify-ca|verify-full)/i.test(connectionString) ||
    /\.supabase\.(co|com)/i.test(connectionString) ||
    /pooler\.supabase/i.test(connectionString);
  return needsSsl ? { rejectUnauthorized: false } : undefined;
}

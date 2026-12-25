# Kanji architecture

API-only Next.js (App Router route handlers) plus a typed client SDK, and the deployed Move package in move/. No UI in this repo; Shay supplies design against docs/FRONTEND-BRIEF.md. Deployed chain state and evidence live in chain/CHAIN.md, chain/evidence.json and chain/evidence-api.json.

## Pieces

- `app/api/**` route handlers. Ownership enforced on every user resource; other users' items return 404. In-memory rate limit buckets on signup, faucet, sponsor, check-ins and uploads, with 429 and retry-after.
- `lib/rules.ts` pure rules: pledge split (equal, remainder last, matching the on-chain split), milestone planning, page counting (40 percent of estimate at 230 wpm, scroll-to-end, rapid-flip and hidden rejection, heartbeat gap cap 15s, idle over 2 minutes ignored), rate limiter. Unit tested.
- `lib/books-data.ts` 18 curated Project Gutenberg titles, approximate word counts labelled. `lib/books-text.ts` fetches text server-side, strips Gutenberg header and footer, paginates at about 450 words, serves from the Walrus aggregator when a blob id is known (BOOKS_WALRUS_JSON, books-walrus.json or data/books-walrus.json), otherwise Gutenberg, with the source labelled in every response. Uploads go to the Walrus testnet publisher with 53 epochs and record blobId and endEpoch. See docs/WALRUS-BOOKS.md.
- `lib/store.ts` data layer. With DATABASE_URL, state persists to Postgres; normalized schema in db/schema.sql. Without it, in-memory and labelled. Never claims Postgres when absent.
- `lib/auth.ts` signed httpOnly session cookie. Demo sessions labelled demo. Google sign-in verified by challenge signature (see frontend brief). Dev fallback session secret is flagged in health.
- `lib/lofi.ts` tagline, mountain climb state, pledge disclosure, Lofi reminder copy, summit badge and Yeti expedition naming. No artwork. `lib/payout.ts` pending-payout state machine: passed only on record_pass digest, practice never passes a real goal, retry idempotent. `lib/reconcile.ts` verified cancel/settle state from pledge object and optional digest. `lib/cron-auth.ts` fail-closed constant-time cron secret check.
- `lib/ai.ts` Gemini via fetch with Lofi the Yeti companion persona, strict JSON validated server-side, pass computed server-side at 60 percent of 6, borderline 50 to 59 gets one extra question, answers delimited as data not instructions, bad JSON or service errors are retryable, never a fail. No key means labelled offline practice questions from the text; practice never triggers payout outside demo mode.
- `lib/config.ts` public testnet ids baked in as defaults (package, config, verifier cap, DBUSDC type, pool, DeepBook package), env overrides, placeholder charity flagged. Health shows the chain configured out of the box.
- `lib/chain.ts` SuiGrpcClient testnet. DeepBook quote first through getQuantityOut in human units; when quoteOut is 0 the pledge builder throws a plain error and takes no money. Swap and create_pledge in one transaction with an explicit coin owned by the sender, leftovers back to the sender, minimum pool size 1 SUI, DEEP fee coin from the quote. Demo pledges placed directly in test SUI with no swap claimed. Builders for settle, cancel, mint_badge, record_pass, extend_deadline and seal approve, all with coin type arguments. Sign and execute parses created pledge and badge objects. Seal transcript encryption with identity as pledge id hex without 0x, default testnet servers, fresh client per call. Sponsor allowlist.
- `lib/checkin-helpers.ts` on a pass: sha256 transcript hash, Seal-encrypt, upload ciphertext to Walrus, record_pass with the hash only. The blob id is stored in the database, never sent on-chain. Each leg labelled in the response with onChain true or false, digest and explorer link. No answers, names or emails on-chain. Plain transcripts are never uploaded.
- Cron route: Lofi reminders due list, pending payout retries, outage extension moves the on-chain final deadline through the verifier, settle expired pledges when a server account is configured, report-only otherwise and says so. Fails closed with 503 when CRON_SECRET is unset, 401 on a wrong secret. vercel.json schedules it daily at 08:00 UTC, free tier. It never settles a goal with a pending payout.

## Deployed Move interface

Module `kanji::pledge`, generic over coin type T. Package, config and cap ids are in lib/config.ts defaults and chain/CHAIN.md.

- `create_pledge<T>(config, coin, book_id: String, milestone_count: u64, final_deadline_ms: u64, clock, ctx)`. Equal split with remainder to the last milestone is enforced on-chain, so shares and per-milestone deadlines are not sent. Charity lives in the on-chain Config.
- `record_pass<T>(cap, pledge, milestone_index: u64, transcript_hash: vector<u8>, clock, ctx)`. Hash only; the encrypted transcript blob id stays in the database.
- `cancel<T>(pledge, clock, ctx)`, reader only, within 24 hours, nothing passed.
- `extend_deadline<T>(cap, pledge, new_deadline_ms: u64, ctx)`, verifier only, later only.
- `settle<T>(config, pledge, clock, ctx)`, anyone, after the final deadline, unpassed shares to charity.
- `mint_badge<T>(pledge, ctx)`, reader only, all milestones passed, no clock argument.
- `seal_approve_transcript<T>(id: vector<u8>, config, pledge, ctx)` with Seal identity equal to the pledge id hex without 0x, threshold 2.

DBUSDC has 6 decimals; pledge micro units match coin units. The demo deployment uses T as test SUI in mist, labelled demo test money, while signed-in pledges swap SUI to DBUSDC on DeepBook against an operator-seeded margin bid (10 SUI at 0.55, refreshed every 3 days). Switching demo coin type needs no contract change, only env.

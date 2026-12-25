# Kanji

Bet on yourself. Rebuild your reading habit with the Yeti.

Pledge test money to finish a book, prove you read it in a short check-in discussion with Lofi the Yeti, and earn the pledge back milestone by milestone. Each confirmed milestone moves Lofi one camp up the mountain. Finishing is the summit.

Live API: https://kanji-api-tau.vercel.app/api/health
Repo: https://github.com/devshaydez/kanji
Sui testnet package: `0x43fbffbc4051d3e958a1ff4105504e05523b9cec3a50b11a7a98c4a5989f4abf`

Status, plainly: the backend, contracts and evidence below are built and live on testnet. The product frontend design is supplied by Shay and is still to be wired to this API, using docs/FRONTEND-BRIEF.md and the typed client in client/. There is no finished consumer app UI in this repo yet, and the root route returns JSON status on purpose. Test money is fake. Nothing here touches real funds.

## Proof a judge can open

Package publish:
https://suiscan.xyz/testnet/tx/FXuqFeYaRbpcEZsN1NpjvRvDqMiSHZ4EFocuPTWWCaQN

Config object (shared):
`0xdeace207b05da8395ba483a5807211b0131c81b79e4408fd43593150d62376ee`

VerifierCap object:
`0xee0aecf6b3a7730dbf1d53cc3366b39b58e12c4077b8238ba419d75d68b1d53a`

Live pledge cycle through the API (create, pass, cancel, badge, settle):
chain/evidence-api.json, with digests such as create
https://suiscan.xyz/testnet/tx/6fceEL6t3B1UaNs43h5B5diNJhzBZkVE4HeABy2Ar4qN
and record_pass
https://suiscan.xyz/testnet/tx/FNZWGLuFjvhpXjM269oFyaxioXfLtxSn2Z6FNT1pjGkK

Live contract scenarios (pass, extend, settle to charity placeholder, cancel, badge):
chain/evidence.json and the table in chain/CHAIN.md. The settle check is exact:
the charity placeholder received 2,000,000 mist, the two unpassed shares, after
the reader had earned 1,000,000 back.

Books on Walrus testnet: 18 of 18 Project Gutenberg titles uploaded, endEpoch
673, readback spot-check byte-identical. Blob ids in books-walrus.json and
docs/WALRUS-BOOKS.md. The API serves pages from Walrus and labels the source.

Seal: threshold 2 encrypt and decrypt round trip on testnet, reader and
verifier can decrypt a transcript, a wrong signer is denied. Detail in
chain/SPIKES.md. Transcripts from check-ins are Seal-encrypted, stored on
Walrus, and only the hash goes on-chain.

DeepBook: a real 0.5 SUI to 18 DEEP swap landed on the whitelisted DEEP_SUI
pool: https://suiscan.xyz/testnet/tx/26EYruwF53HTwWzZC1MD7eyTkHkVc3zEHwts7AwjwBj4

Tests: Move 18 passed. Web/API 68 passed across 5 files, including 21 security regression tests and payout, reconcile and cron-auth regressions. Typecheck clean.
CI runs both suites on push (.github/workflows/ci.yml).

## How it works

1. Sign in with Google through Enoki zkLogin, so no account setup is shown.
2. Pick a book from the free library, set a goal, pledge an amount. The
   confirmation rules are fixed: equal split across milestones with the
   remainder on the last, final deadline 3 days after the goal ends, full
   refund on cancel within 24 hours if nothing has passed.
3. Read in the app. The server times each page: scrolled to the end plus
   active time of at least 40 percent of the estimate at 230 words per
   minute, with the page word count derived on the server from the actual
   book text, never sent by the client. Flings and rapid flips do not
   count. Skimmed pages are listed. A check-in refuses to start, and
   refuses answers, until every page in the milestone was counted.
4. Discuss each milestone with Lofi the Yeti, the AI reading companion: 3 main questions plus follow-ups,
   scored 0 to 2 on accuracy, detail and consistency, pass at 60 percent,
   one hint per question, retry with fresh questions, appeal to a human.
5. A passed check-in first becomes pending-payout. It becomes passed and
   counted as returned only when record_pass confirms on testnet with a
   stored digest. If that call fails, the pass stays saved and payout can
   be retried without redoing the check-in. Our settle route and cron
   refuse to settle a goal while a share is pending payout. After the
   final deadline anyone can settle, and only unpassed shares go to the
   Lofi Foundation.
6. Finish for the non-transferable summit badge, history and a shareable card.
   Reading clubs are Yeti expeditions climbing together.

The contract, not the AI or an admin, decides where money can go. The server
holds a VerifierCap that can record passes and extend deadlines later only.
It cannot shorten a deadline, move locked money elsewhere, or cancel a pledge.

## Run it with no keys

```
npm ci
npm test
npm run typecheck
npm run build
npm start
curl localhost:3000/api/health
curl localhost:3000/api/books
```

Keyless, the API serves the Walrus-backed library, demo sign-in, goals,
server-timed reading, labelled practice check-ins, dashboard, history,
badges, settings, Yeti expedition clubs, streak leaderboard, appeals and delete-my-data.
Public chain ids default in lib/config.ts, so health shows the deployed
package with no setup.

Full demo cycle against a running server (real reading time, minute-scale
deadlines, on-chain legs when demo and verifier keys are set):

```
BASE_URL=http://localhost:3000 npm run demo-cycle
```

Move tests: `cd move && sui move test </dev/null` with sui CLI testnet-v1.86.1.

Environment variables, what each is for and where to create it free: ENV.md.
Frontend contract for the design integration: docs/FRONTEND-BRIEF.md plus
client/index.ts. Architecture: docs/ARCHITECTURE.md. Chain detail and exact
signatures: chain/CHAIN.md. Spike evidence: chain/SPIKES.md.

## Security checks

- Check-ins refuse to start or accept answers until every milestone page
  was counted as read, naming missing and skimmed pages.
- Page word counts are derived on the server from the book text. A client
  sent count is ignored.
- A pledge id is verified on testnet (type, reader, book, amount, shares,
  deadline, status) before attach. Demo pledges are capped per user and
  connection, with a balance reserve. Sign-in signature verification
  passes a real Sui client.
- Payout is a state machine: pending-payout until record_pass confirms,
  then passed with digest. Practice mode never marks a real goal passed
  or pending. Retry payout is idempotent.
- Signed-in cancel and settle reconcile from the pledge object and
  optional transaction digest before the goal changes state.
- Cron fails closed without CRON_SECRET and compares secrets in constant
  time. vercel.json schedules it daily on the free tier.

## Limits, stated plainly

- Frontend design and app screens are Shay's and still pending. This repo
  is backend, contracts, evidence and a typed client. No consumer UI is
  claimed. No Lofi artwork or logo is used; ask the Lofi team before
  using their artwork. There is no LOFI token in this version.
- The DeepBook SUI_DBUSDC test pool currently has no bids, so a signed-in
  pledge quote returns zero and the API refuses the pledge with a plain
  error and takes no money. The swap and create_pledge PTB builder is
  quote-first with a minimum output. Live pledge evidence therefore ran
  with demo test SUI as the coin type, labelled everywhere. The contract is
  generic over coin type and needs no change to run on DBUSDC once the pool
  has bid liquidity or DBUSDC is obtained through the DeepBook request form.
- The charity address on-chain is a clearly labelled placeholder, flagged in
  /api/health as charityIsPlaceholder. It is not the Lofi Foundation address.
  The real address must come from the organisers, then it is set in env and
  repointed on-chain with the AdminCap.
- Google sign-in, Enoki sponsoring and Gemini grading are built and
  env-gated. Without those keys the API says so plainly and check-ins run
  in labelled practice mode that never claims an AI grade. Demo mode still
  runs the full cycle on testnet with a server-held demo account.
- Without DATABASE_URL the store is in-memory and labelled as such in
  health. With DATABASE_URL set, state persists to Postgres (snapshot row
  created automatically; normalized schema in db/schema.sql for Supabase),
  and health only claims Postgres after a load has succeeded.
- Demo pledges come from a server demo account, so demo goals are capped:
  one active per user, daily limits per user, connection and globally,
  plus a balance reserve guard. The faucet funds only the signed-in
  reader own address.
- Walrus book blobs expire at epoch 673 and need renewal before then.
  Seal testnet key servers carry no availability guarantee.
- Reading checks discourage faking, they do not make it impossible. A
  script can send heartbeats over time and an LLM can answer questions
  about public-domain books. The gate raises the cost and catches casual
  skimming, and that is the honest claim.
- The contract settle() can be called directly by anyone after the final
  deadline and cannot see an off-chain passed check-in. Our API and cron
  retry pending payouts and refuse to settle while one is pending, but a
  direct on-chain settle before payout confirms can still send that share
  to charity. Closing that fully needs a contract change and redeploy.
- The verifier is a single server key. It can wrongly pass or withhold a
  pass, which is disclosed, with an appeal path. Real money is out of
  scope and would need legal review and an audit first.

Built for CLAY III (Lofi x Sui), AI product track. Submission copy and demo
script: docs/SUBMISSION.md and docs/DEMO-SCRIPT.md.

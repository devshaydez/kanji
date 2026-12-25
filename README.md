# Kanji

Bet on yourself. Rebuild your reading habit with the Yeti.

Pledge test money to finish a book, prove you read it in a short check-in discussion with Lofi the Yeti, and earn the pledge back milestone by milestone. Each confirmed milestone moves Lofi one camp up the mountain. Finishing is the summit.

Live API: https://kanji-api-tau.vercel.app/api/health
Repo: https://github.com/devshaydez/kanji
Sui testnet package (v2, grace and dispute hold): `0xfc12983495a40ef4b565f607b8f9a030e7d136b4540b13a28789705e36f1e933`

Status, plainly: the backend, contracts and evidence below are built and live on testnet. The product frontend design is supplied by Shay and is still to be wired to this API, using docs/FRONTEND-BRIEF.md and the typed client in client/. There is no finished consumer app UI in this repo yet, and the root route returns JSON status on purpose. Test money is fake. Nothing here touches real funds.

## Proof a judge can open

Package v2 publish:
https://suiscan.xyz/testnet/tx/AtKnj1cdbd45ZvMGD3S4AyHkknXQGR1MzCjby5Z66dhU

Config object (shared):
`0x1012dfb427b14638fd89a5af4072d72d49ff554a4976eeee253a93171938f2ef`

VerifierCap object:
`0xae11e99e2b1e3f9c219d4d129966783666b5602ae73249b119054c3de5a279a8`

ReviewerCap object:
`0xb9e2cfa6596eeb275550b3bf3b80331b060c71be8744e3fbe06a8e1ae1c015e0`

The v1 package `0x43fbffbc4051d3e958a1ff4105504e05523b9cec3a50b11a7a98c4a5989f4abf`
is superseded by v2; v1 pledges remain readable on testnet.

Live expanded cycle through the production API (25 Dec 2026,
chain/evidence-api.json expandedCycle): expedition created and joined,
vouch recorded with milestone still open, journal note Seal-encrypted to
Walrus and read back, wrong owner 404, page read for real server-timed
seconds, voice check-in transcribed by Gemini with a follow-up building
on the spoken answer, passed at 83 percent with record_pass
https://suiscan.xyz/testnet/tx/8Wrvf6xQfFPDZPsPn4jQbUVC2iQTr5tG76CtTbd4MPtU
then a short-deadline goal entered grace, settle refused 409, dispute
opened, reviewer uphold paid on testnet
https://suiscan.xyz/testnet/tx/6npeikPcKgf1riYtf1Nt8sDSiJzz5yPvd2Tricj1s9Wm
Earlier v1 API cycle digests remain in the same evidence file.

Live contract scenarios v2 (pass, dispute in grace, settle held with a real
aborted transaction, reviewer uphold pays, pass during grace, badge, dispute
reject clears hold, extend, cancel): chain/evidence.json scenariosV2, digests
such as open_dispute
https://suiscan.xyz/testnet/tx/4xtN5VDBXTEmR5uzUaRHZjbShHaGX7wrsYeLWPmf898f
and resolve uphold
https://suiscan.xyz/testnet/tx/2Q1wnRTpaBGDxYxCuiDbrqn5xC76kDL28R3SDUQH6YJu
Settle after the full 48 hours is proven by Move clock tests; the v1 settle
check was exact: charity placeholder received 2,000,000 mist, the two
unpassed shares, after the reader had earned 1,000,000 back.

Books on Walrus testnet: 18 of 18 Project Gutenberg titles uploaded, endEpoch
673, readback spot-check byte-identical. Blob ids in books-walrus.json and
docs/WALRUS-BOOKS.md. The API serves pages from Walrus and labels the source.

Seal: threshold 2 encrypt and decrypt round trips on testnet for check-in
transcripts and private journal notes. Reader and verifier can decrypt, a
wrong signer is denied. Journal ciphertext is stored on Walrus and fetched
back byte-identical before decrypting (chain/evidence.json journalSeal).
Only the transcript hash goes on-chain.

DeepBook: operator-seeded margin bid, real 1 SUI to 0.55 DBUSDC swap and
0.5 DBUSDC pledge, digests in chain/evidence.json deepbookMargin and the
limits section below. Earlier 0.5 SUI to 18 DEEP swap:
https://suiscan.xyz/testnet/tx/26EYruwF53HTwWzZC1MD7eyTkHkVc3zEHwts7AwjwBj4

Tests: Move 27 passed. Web/API 80 passed across 7 files, including 21 security regression tests and payout, dispute, vouch, voice and reviewer-gate regressions. Typecheck clean.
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
4. Discuss each milestone with Lofi the Yeti, the AI reading companion, by
   voice or typing: 3 main questions plus follow-ups that build on what the
   reader just said, scored 0 to 2 on accuracy, detail and consistency, pass
   at 60 percent, one hint per question, retry with fresh questions.
5. A passed check-in first becomes pending-payout. It becomes passed and
   counted as returned only when record_pass confirms on testnet with a
   stored digest. If that call fails, the pass stays saved and payout can
   be retried without redoing the check-in. After the final deadline a
   48-hour grace period runs, enforced by the contract: settlement cannot
   run inside grace, and a reader dispute opened in time holds settlement
   on-chain until a human reviewer resolves it. Uphold pays the share;
   reject clears the hold. Only then can anyone settle, and only unpassed
   shares go to the Lofi Foundation.
6. Finish for the non-transferable summit badge, history and a shareable card.
   Yeti Expeditions are small groups reading the same book with their own
   pledges; members vouch for each other's check-ins as a support signal
   that never passes a milestone or moves money. A private reading journal
   keeps notes Seal-encrypted on Walrus, readable only by the owner session.

The contract, not the AI or an admin, decides where money can go. The server
holds a VerifierCap that can record passes and extend deadlines later only,
and a ReviewerCap that can resolve disputes (uphold pays that share, reject
clears the hold). Neither can shorten a deadline, settle inside grace or
under a dispute hold, move locked money elsewhere, or cancel a pledge.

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
badges, settings, Yeti expeditions and vouches, journal metadata, streak leaderboard, disputes and delete-my-data.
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
- Settlement is held by the contract for 48 hours after the final deadline
  and while any dispute is open. The dispute resolve route fails closed
  without REVIEWER_SECRET. Vouches are validated member-only, never self,
  once per milestone, and cannot change payout state. Voice uploads are
  type and size limited, transcribed as data, and scored by the same rubric
  as typing. Journal notes are encrypted before storage; other readers get
  404 and a wrong Seal signer is denied by the key servers.

## Limits, stated plainly

- Frontend design and app screens are Shay's and still pending. This repo
  is backend, contracts, evidence and a typed client. No consumer UI is
  claimed. No Lofi artwork or logo is used; ask the Lofi team before
  using their artwork. There is no LOFI token in this version.
- The DeepBook SUI_DBUSDC test pool had no bids and DBUSDC has no faucet
  (the token-request form is closed). We seeded liquidity ourselves:
  borrowed 5.51 DBUSDC from the DeepBook margin pool against 4 faucet SUI
  collateral and placed a bid of 10 SUI at 0.55 DBUSDC
  (https://suiscan.xyz/testnet/tx/44w1ChB9QzG3JwPaAJWzJsgg1tgVpcPvraeSt2ChsUgm).
  This is operator-seeded testnet liquidity, not organic market liquidity.
  Margin orders expire within 3 days, so the bid must be refreshed by
  28 Dec 2026 (chain/scripts/10-deepbook-margin.ts). A real 1 SUI to
  0.55 DBUSDC swap then landed
  (https://suiscan.xyz/testnet/tx/6gP8vFuosATqeQuE3HpqMHqGHbLW8XLyYQLPVitGFTo3)
  and a 0.5 DBUSDC pledge was created from it
  (https://suiscan.xyz/testnet/tx/EAsPt6SKwnjPYCAXV7sL5j7ryiec7eR9WU37P2ojAhAR).
  The swap builder stays quote-first with minimum output and refuses
  plainly, taking no money, if the bid lapses. The taker side needs a
  small DEEP balance for the pool fee. Demo pledges still run in demo
  test SUI, labelled everywhere.
- The charity address on-chain is a clearly labelled placeholder, flagged in
  /api/health as charityIsPlaceholder. It is not the Lofi Foundation address.
  The real address must come from the organisers, then it is set in env and
  repointed on-chain with the AdminCap.
- Google sign-in, Enoki sponsoring, Gemini grading and Postgres are
  configured on the live deployment (health flags true, store postgres).
  A live zkLogin signature still needs one human Google sign-in through
  the gated dev harness at /dev/zklogin or Shay's frontend; it is not
  claimed until that runs. Without keys the API says so plainly and
  check-ins run in labelled practice mode that never claims an AI grade.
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
- The 48-hour grace also covers pending payouts: record_pass may land
  during grace and while a dispute on that milestone is open, so an earned
  share has two days plus any dispute hold to confirm before settlement
  can run. A payout still unconfirmed after grace with no dispute open
  could still be settled to charity by a direct settle call; the API and
  cron retry pending payouts first and refuse to settle while one pends.
- The verifier and reviewer are single server keys held by the operator
  on testnet. They can wrongly pass, withhold, or resolve, which is
  disclosed. Real money is out of scope and would need legal review, a
  real reviewer process and an audit first.

Built for CLAY III (Lofi x Sui), AI product track. Submission copy and demo
script: docs/SUBMISSION.md and docs/DEMO-SCRIPT.md.

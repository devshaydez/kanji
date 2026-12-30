# Kanji evidence

Full proof record, formerly the project README. Paths below are relative to this file in docs/.

Bet on yourself. Rebuild your reading habit with the Yeti.

Pledge test money to finish a book, prove you read it in a short check-in discussion with Lofi the Yeti, and earn the pledge back milestone by milestone. Lofi walks the trail as pages count and reaches each camp when its milestone confirms. Finishing is the summit.

Live app: https://kanji-yeti.vercel.app
Live API health: https://kanji-yeti.vercel.app/api/health
Repo: https://github.com/devshaydez/kanji
Sui testnet package (v3, grace/dispute hold plus uploaded-material access): `0xb90358068c7ba95623d20a1d8e22e5ce9a6c37b702863bcdddd49ddb7878a595`

Status, plainly: the full app is live at the link above. Shay's supplied frontend (landing, sign-in, onboarding, library, reader, check-in, dashboard, wallet, Ask Lofi, expeditions, materials, journal, history, leaderboard, settings) is wired to the real backend in this repo, with Google sign-in through Enoki, one-time onboarding (set your name, interests, reading days, session length, reminder, pledge terms), demo entry, server-timed reading, server-graded check-ins, testnet pledges, and a wallet that claims and withdraws free test funds. Screens blur in on enter, blur out on exit, and sections blur in and pop up on scroll; `prefers-reduced-motion` disables the motion. The alignment audit is FRONTEND-AUDIT.md. Test money is fake. Nothing here touches real funds.

## Proof a judge can open

Package v3 publish:
https://suiscan.xyz/testnet/tx/69g3BNjTzqfAusngjxRHZ6NarvMwTjMnRjtTtti2ra2E

Config object (shared):
`0x102bfceab3bded87b96d4de27f83de46ef5ad16477dbcfaa62d8b37c030d05ce`

VerifierCap object:
`0x76af2e2a8a456a0cfda17a6d00a49286fdd193598c40f230c0bde0b254d77c75`

ReviewerCap object:
`0xbd6ead2b6a366612230b045986fd732b5fa851a58fed28e9495bf603b87fa23d`

The v2 package `0xfc12983495a40ef4b565f607b8f9a030e7d136b4540b13a28789705e36f1e933`
is superseded by v3 (evidence tagged kanji-v2-76207e0); v2 pledges remain
readable on testnet. v3 adds kanji::material: a shared MaterialAccess
object (owner, members, removed flag) that Seal checks before any
uploaded file can be decrypted.

Live material access scenarios v3 (../chain/evidence.json
materialScenariosV3): access object created
https://suiscan.xyz/testnet/tx/EU6znKERwzCRzsUwV5WKMtQy4v9wCHuwiYFaJShzbZMK
bundle Seal-encrypted to Walrus blob Us1q-EZNEMLwk4MRfo8qddi--5wu2UPJ2TfqR4ngLcQ, fetched back
byte-identical. Owner decrypted, non-member denied, added member
decrypted, reported material still readable, removed member denied,
removed material denied even for the owner, restored owner decrypted
again. Pledge create and record_pass also reran on v3.

Live expanded cycle through the production API (25 Dec 2026,
../chain/evidence-api.json expandedCycle): expedition created and joined,
vouch recorded with milestone still open, journal note Seal-encrypted to
Walrus and read back, wrong owner 404, page read for real server-timed
seconds, voice check-in transcribed by Gemini with a follow-up building
on the spoken answer, passed at 83 percent with record_pass
https://suiscan.xyz/testnet/tx/8Wrvf6xQfFPDZPsPn4jQbUVC2iQTr5tG76CtTbd4MPtU
then a short-deadline goal entered grace, settle refused 409, dispute
opened, reviewer uphold paid on testnet
https://suiscan.xyz/testnet/tx/6npeikPcKgf1riYtf1Nt8sDSiJzz5yPvd2Tricj1s9Wm
Earlier v1 API cycle digests remain in the same evidence file.

Live Google sign-in proof (27 Dec 2026, ../chain/evidence-api.json
zkloginProof): the operator Google account signed in through Enoki zkLogin
at the gated dev harness, address
0x10883d3e11ca80947aafb8272f96848455d26e013bda029efbe8d2ded3551aec,
challenge 200, zkLogin signature produced, POST /api/auth/enoki 200
with auth google-enoki and demo false, GET /api/me 200 with address
matching. The harness gate was closed after the proof.

Live group-uploads cycle through the production API (26 Dec 2026,
../chain/evidence-api.json materialsCycle): upload without rights
confirmation refused 400, text/PDF/EPUB/DOCX uploads 201 with server
pages, scanned image-only PDF recognised by OCR (213 words), non-member
pages 404, group created with material, schedule and pledge amount,
invite accepted, member pages 200, two members locked independent demo
pledges, page read for real server-timed seconds, vouch recorded,
Lofi check-in questions came from the uploaded text and passed at 100
percent with record_pass
https://suiscan.xyz/testnet/tx/2Q73eb7FgwgnLMgGhoRDXrXSWp2rm1a41JjtRvbtwctG
progress board showed summit for the creator and base camp for the
mate, report landed on-chain, owner remove landed on-chain and member
pages closed with 404.

Live contract scenarios v2 (pass, dispute in grace, settle held with a real
aborted transaction, reviewer uphold pays, pass during grace, badge, dispute
reject clears hold, extend, cancel): ../chain/evidence.json scenariosV2, digests
such as open_dispute
https://suiscan.xyz/testnet/tx/4xtN5VDBXTEmR5uzUaRHZjbShHaGX7wrsYeLWPmf898f
and resolve uphold
https://suiscan.xyz/testnet/tx/2Q1wnRTpaBGDxYxCuiDbrqn5xC76kDL28R3SDUQH6YJu
Settle after the full 48 hours is proven by Move clock tests; the v1 settle
check was exact: charity placeholder received 2,000,000 mist, the two
unpassed shares, after the reader had earned 1,000,000 back.

Books on Walrus testnet: 18 of 18 Project Gutenberg titles uploaded, endEpoch
673, readback spot-check byte-identical. Blob ids in ../books-walrus.json and
WALRUS-BOOKS.md. The API serves pages from Walrus and labels the source.

Seal: threshold 2 encrypt and decrypt round trips on testnet for check-in
transcripts and private journal notes. Reader and verifier can decrypt, a
wrong signer is denied. Journal ciphertext is stored on Walrus and fetched
back byte-identical before decrypting (../chain/evidence.json journalSeal).
Only the transcript hash goes on-chain.

DeepBook: operator-seeded margin bid, real 1 SUI to 0.55 DBUSDC swap and
0.5 DBUSDC pledge, digests in ../chain/evidence.json deepbookMargin and the
limits section below. Earlier 0.5 SUI to 18 DEEP swap:
https://suiscan.xyz/testnet/tx/26EYruwF53HTwWzZC1MD7eyTkHkVc3zEHwts7AwjwBj4

Wallet withdraw proof (29 Dec 2026): free balance can leave the app to any Sui testnet address, test SUI or DBUSDC, while locked pledge shares cannot be withdrawn. Live transfers with the same withdraw builder: 0.01 test SUI https://suiscan.xyz/testnet/tx/5TyiBJURu852zw1HUpBAQ86g89m3TPNg7gVQtriSf8Lp and 0.01 DBUSDC https://suiscan.xyz/testnet/tx/5mzk32eY8c1uDNd5e9zjcTTL8R3BXctNQ7iWQx9L8vcV with recipient balances rising by the exact amounts. Signed-in readers sign the withdraw themselves (Enoki sponsor with self-paid fallback); the server confirm step verifies the digest paid the exact amount, address and coin before recording it. The shared demo account cannot withdraw.

Lofi is the trail companion, not a logo: he hosts check-ins by voice or
typing, waits at camp on missed days without shaming, holds your place
during pending payout and disputes, and climbs camp by camp to the
summit badge. Classmates form a Yeti expedition around shared material,
each with their own pledge, see each other's progress and vouch for
effort. Personality research, voice bible and copy bank:
PERSONALITY.md. Fan-made artwork of Lofi, created for the CLAY III hackathon.

Tests: Move 43 passed (27 pledge, 16 material access). Web/API 175 passed across 25 files, including 21 security regression tests, payout, dispute, vouch, voice, reviewer-gate, upload parser guards, material access and Telegram reminder regressions. Typecheck clean.
CI runs both suites on push (../.github/workflows/ci.yml).

## How it works

1. Sign in with Google through Enoki zkLogin, then set your name, interests, reading days, session length and reminder once in onboarding. Returning readers go straight to their climb. Claim free test funds in the wallet (about 10.5 test SUI per tap, no ceiling, repeatable) and withdraw free test SUI or DBUSDC to a Sui testnet address at any time; locked shares stay locked until they are earned back, refunded or settled.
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
7. Or upload your own material: PDF, EPUB, DOCX or text, with a rights
   confirmation ("I have the right to share this material with my group in
   Kanji.") required before anything is stored. The server splits it into
   pages with server word counts; scanned PDFs are read with text
   recognition. The file and its text are Seal-encrypted before Walrus,
   and the on-chain MaterialAccess rule means only the owner and members
   of a group it is shared with can open it. A group creator sets the
   material, schedule and pledge amount and invites classmates; each
   member locks their own pledge, so one person missing never touches
   anyone else's money. Members see each other's progress and vouch.
   Report and remove options exist for material and groups.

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
Public chain ids default in ../lib/config.ts, so health shows the deployed
package with no setup.

Full demo cycle against a running server (real reading time, minute-scale
deadlines, on-chain legs when demo and verifier keys are set):

```
BASE_URL=http://localhost:3000 npm run demo-cycle
```

Move tests: `cd ../move && sui move test </dev/null` with sui CLI testnet-v1.86.1.

Environment variables, what each is for and where to create it free: ../ENV.md.
Frontend: Shay's supplied screens in ../app/ and ../components/, wired through
../frontend/ to the typed client in ../client/index.ts. Audit and slug
reconciliation: FRONTEND-AUDIT.md. Contract: FRONTEND-BRIEF.md. Architecture: ARCHITECTURE.md. Chain detail and exact
signatures: ../chain/CHAIN.md. Spike evidence: ../chain/SPIKES.md.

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
  time. ../vercel.json schedules it daily on the free tier.
- Settlement is held by the contract for 48 hours after the final deadline
  and while any dispute is open. The dispute resolve route fails closed
  without REVIEWER_SECRET. Vouches are validated member-only, never self,
  once per milestone, and cannot change payout state. Voice uploads are
  type and size limited, transcribed as data, and scored by the same rubric
  as typing. Journal notes are encrypted before storage; other readers get
  404 and a wrong Seal signer is denied by the key servers.

## Limits, stated plainly

- Fan-made artwork of Lofi, created for the CLAY III hackathon. There is no LOFI token in this version.
  Every catalogue book has its own cover: ten supplied with the design,
  eight public-domain Project Gutenberg covers.
- The DeepBook SUI_DBUSDC test pool had no bids and DBUSDC has no faucet
  (the token-request form is closed). We seeded liquidity ourselves:
  borrowed 25.5 DBUSDC from the DeepBook margin pool against 12 faucet SUI
  collateral and placed a bid of 45 SUI at 0.55 DBUSDC on 28 Dec 2026
  (https://suiscan.xyz/testnet/tx/4D4ifMfbuu3nUKuNjKXGEYu2dcFpnDNn7RbjWtv3THDr),
  so a $20 pledge (about 36.4 SUI at the seeded rate) fills; selling
  45 SUI quotes 24.75 DBUSDC. This is operator-seeded testnet liquidity,
  not organic market liquidity. Margin orders expire within 3 days, so
  the bid refreshes every 2 days in CI (../chain/scripts/10-deepbook-margin.ts
  with FORCE_BID_REFRESH=1). A real 1 SUI to 0.55 DBUSDC swap then landed
  (https://suiscan.xyz/testnet/tx/FRVdE2E9CS1p12x3ghCgggyR134hMFr85cyMxmVDweSE)
  and a 0.5 DBUSDC pledge was created from it
  (https://suiscan.xyz/testnet/tx/HFRfg7n4Ljes86zoPxg3A3dPahStj2N1Uq8E6sqpFRZt).
  Each Claim test funds tap adds about 10.5 test SUI, about $5 worth,
  on top of the reader balance in about a second from a pre-funded operator
  pool kept abundant at a 200 test SUI target (about 19 full claims):
  hourly parallel refill jobs from the public faucet, plus a background
  refill after every claim below target. The slow faucet is never in the
  reader path, so a claim does not hang. There is no
  claim ceiling and no pledge maximum; pool depth is the only limit
  and the swap builder refuses plainly above it.
  The swap builder stays quote-first with minimum output and refuses
  plainly, taking no money, if the bid lapses. The taker side needs a
  small DEEP pool fee, bought inside the pledge transaction when the
  reader holds none. The swap auto-sizes from the live quote. Demo pledges still run in demo
  test SUI, labelled everywhere.
- The charity address on-chain is the real Lofi Foundation Sui address
  0xb1a99b2135e594ed62506352a79362a146dda11398cacb187cb42533b66ce69c, repointed in the pledge Config with the AdminCap
  (set_charity tx in ../chain/evidence.json). Testnet funds are fake, so no
  real value reaches the foundation in this demo; on mainnet the same
  routing would send real funds there.
- Google sign-in, Enoki sponsoring, Gemini grading and Postgres are
  configured on the live deployment (health flags true, store postgres).
  Live Google sign-in through Enoki zkLogin is proven end to end
  (27 Dec 2026, zkloginProof in ../chain/evidence-api.json) and the dev
  harness gate is closed again. Without keys the API says so plainly and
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
- Uploads are capped at 4MB because the free hosting tier limits request
  bodies to about 4.5MB. Scanned PDF text recognition is capped at 30
  pages and the same 4MB, and recognised text can misread names and
  numbers; uploads that use it are labelled. Material access changes are
  executed by the operator key after API session and permission checks,
  so the operator is trusted to mirror membership honestly; the Seal
  rule itself is enforced by the contract. Reported material stays
  readable until an owner or reviewer removes it.
- The verifier and reviewer are single server keys held by the operator
  on testnet. They can wrongly pass, withhold, or resolve, which is
  disclosed. Real money is out of scope and would need legal review, a
  real reviewer process and an audit first.

Built for CLAY III (Lofi x Sui), AI product track. Submission copy and demo
script: SUBMISSION.md and DEMO-SCRIPT.md.


## Operations notes

- Claim pool: target 200 test SUI, refilled hourly by
  `../.github/workflows/claim-pool-refill.yml` (parallel jobs) and in the
  background after claims below target.
- DeepBook: the operator-seeded testnet bid expires within 3 days.
  A GitHub Actions workflow (`../.github/workflows/deepbook-refresh.yml`)
  refreshes it every 2 days when the `KANJI_KEYS_JSON` repository
  secret is set, and a daily Vercel cron (`/api/cron/deepbook`)
  verifies the quote is still live. Without the secret, refresh
  locally with `FORCE_BID_REFRESH=1` before expiry.
- Fan-made artwork of Lofi, created for the CLAY III hackathon. The charity address is the real Lofi Foundation
  address, corroborated from the foundation's public posts.
- Contact: GitHub issues on this repository.

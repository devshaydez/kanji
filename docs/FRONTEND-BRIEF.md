# Kanji frontend brief

Tagline: "Bet on yourself. Rebuild your reading habit with the Yeti." Inside the app and submission say "pledge", not "bet" or "gambling", apart from that tagline as given.

Shay's supplied screens are wired to this API in the same Next.js app (app/ pages, components/, frontend/ wiring, audit in docs/FRONTEND-AUDIT.md). Fan-made artwork of Lofi, created for the CLAY III hackathon. This brief plus `client/index.ts` (typed SDK, no UI) is the contract the screens were wired against.

## Copy constraints (hard rules)

- The words gas and token never appear in UI copy, in any case. Wallet is used only for the wallet screen and pill Shay asked for on 28 Dec 2026; Lofi's own lines still never say it.
- Wherever pledging is shown, say plainly: test money is fake, it has no real value.
- Check-in screen must disclose: answers are sent to the AI provider to score, and on the free tier the provider may use prompts to improve its service, so no personal details in answers. The API returns this text in `note`; show it.
- No em dashes in user-facing copy. Fan-made artwork of Lofi, created for the CLAY III hackathon. Lofi is present as the named reading companion in copy and API state. There is no LOFI token.
- Never claim on-chain, AI-graded, or stored when the API says otherwise. Every such state is labelled in responses (`onChain.onChain` true or false with digest and explorer link, `onChain.note`, `mode`, `legs`, health `configured`). Show those labels. The charity address is the real Lofi Foundation address; always pair it with the testnet note that no real value reaches the foundation in this demo.
- Leaderboard shows streaks only, never money. Opt-in only.

## Auth: what the client must do

Demo: `POST /api/auth/demo` sets an httpOnly session cookie. Done.

Google via Enoki (only when health says enokiPublic and googleClient are true; otherwise show a plain not-configured notice plus demo entry):

1. Call the Enoki registration helper from `@mysten/enoki` with `apiKey: NEXT_PUBLIC_ENOKI_PUBLIC_KEY`, a `SuiGrpcClient` testnet client, `network: "testnet"`, `providers: { google: { clientId: NEXT_PUBLIC_GOOGLE_CLIENT_ID, redirectUrl: location.origin } }`. It returns `{ wallets, unregister }`; take `wallets.google` as the account provider below and call `unregister` on unmount. Warn the user a popup may appear before triggering it.
2. Connect: `google.features["standard:connect"].connect()` gives accounts with address.
3. `POST /api/auth/challenge` returns `{ message }`.
4. Sign it (the `chain` field is required by Enoki even though the wallet type marks it optional): `google.features["sui:signPersonalMessage"].signPersonalMessage({ message: new TextEncoder().encode(message), account, chain: "sui:testnet" })`.
5. `POST /api/auth/enoki` with `{ address, signature }`. Server verifies the signature against the address before creating the session. An address alone is never trusted.
6. `POST /api/auth/logout` clears the session. `GET /api/me` is the session check (401 when signed out).

## Screens and their data

- Landing / sign-in: tagline above, `GET /api/health` for the configured/missing panel. Google button only when configured, demo entry always. Test money fake disclosure.
- Onboarding `/onboarding`, shown once after first sign-in: set your name first, then interests/genres, reading days, session length, reminder, and pledge terms. Saved to the account (`onboardingCompleted` in settings); returning readers skip straight to the dashboard or their return path. Dashboard greets the reader by name.
- Wallet `/wallet` plus the balance pill on app screens: total test dollars (DBUSDC ready plus test SUI at the live DeepBook quote), claim test funds (about 10.5 test SUI per tap, no ceiling, repeatable, from an operator pool kept at a 200 test SUI target with hourly refill), locked/earned-back/routed totals, address copy, transactions with explorer links, how money moves, and withdraw free test SUI or DBUSDC to a Sui testnet address. Test money is fake, stated on the screen.
- Ask Lofi: reading and app help only, book suggestions, pace plans, voice input. It cannot pass check-ins or move money. See docs/LOFI-ASK.md.
- Motion: screens blur in on enter and blur out on exit (internal links intercepted for the exit), sections and cards blur in and pop up on scroll reveal. Opacity, filter and a small translate only, no layout shift. `prefers-reduced-motion` disables all of it. Reader and check-in are excluded from scroll reveal.
- Library: `GET /api/books?q=&category=` returns books with approxPages, approxMinutes, wordCountLabel "approximate", categories, licenceNote. Search, category filter, length and reading time display are client-side from that.
- Book page: `GET /api/books/:id/pages?from=1&count=1` for first page, totalPages, source label, licence. Link to goal setup and demo setup.
- Goal and pledge setup, then confirmation rules screen: pledge amount in test dollars, quick choices plus a custom amount, no maximum (pool depth is the only limit, refused plainly); milestone count; days, or demo minutes. Confirmation must show the API `disclosure` object clearly before pledging: equal split with rounding remainder in the last share, each confirmed pass earns its share back, unfinished shares go to the Lofi Foundation after the final deadline (goal end plus 3 days), cancel full refund within 24 hours if nothing passed, what can be lost is the unpassed shares and nothing else, test money is fake, no LOFI token. Show `disclosure.charityAddress` as the real Lofi Foundation address, with the testnet fake-money note. Then `POST /api/goals`.
- Reader: pages from `GET /api/books/:id/pages`, heartbeat protocol below, font size, dark mode, bookmarks and resume via `PATCH /api/goals/:id` (`currentPage`, `bookmark` toggles), skimmed pages list from goal or heartbeat response.
- AI check-in chat with Lofi the Yeti as companion: protocol below. Practice mode must say Lofi is not grading.
- Dashboard: `GET /api/dashboard` (tagline, streak, badges, locked/returned/charity/pendingPayout totals in micro units, goals with progress, mountain state and nextDeadline). Mountain: confirmed milestones are camps reached, pending payout camps do not move Lofi yet, all confirmed is summit. Show `mountain.label` or your design equivalent. Cancel, settle and badge buttons call their endpoints and show the returned `note` plus the `onChain` leg (digest and explorer link when it landed). When a response carries `txKindBytes`, run the sponsor and sign steps below; the goal is not cancelled, settled or badged until that lands.
- History and badges: `GET /api/history`, `GET /api/badges`. Completion badge is the summit badge.
- Settings: `GET/PATCH /api/settings` (reminders, leaderboardOptIn, longerCheckinTime, darkReader, fontSize, name, timezone saved from the browser). Web push: `GET/POST/DELETE /api/push`, `POST /api/push/test`, service worker /sw.js, permission only after reminders tap, off removes subscription, iPhone Add to Home Screen. Telegram: `GET /api/telegram` state, `POST /api/telegram` one-time connect link, `DELETE /api/telegram` disconnect, `POST /api/telegram/test` sends a Lofi test message to the connected chat (409 plainly if not connected); /stop in Telegram also disconnects. Delete my data: `DELETE /api/me`, confirm first, show returned note that public test network records stay.
- Yeti Expeditions: `GET/POST /api/expeditions`, join with invite code, leave, and vouch. See expedition section below. Legacy `GET /api/clubs` still lists seeded expeditions.
- Reading journal: private notes list, write, read, delete, export. See journal section below.
- Disputes and grace countdown: goal responses carry `grace` (graceEndsAt, settleOpensAt, inGrace, disputeWindowOpen). See fair payouts section below.
- Streak board: `GET /api/leaderboard`.
- Share card: `GET /api/goals/:id/share` returns card data; rendering and copy-link are frontend.
- Demo entry: demo sign-in, then goal setup with demo true and minute deadlines. One active demo goal per user, with daily caps per user and connection; a 429 explains the cap, show it and offer finishing the active demo goal first. Label demo everywhere, and show onChain.note. On a demo deployment the pledge is real on testnet in a small amount of demo test SUI, placed directly with no swap; say exactly that, with the digest and explorer link from the response.

Money is always micro units in the API: 1 test dollar = 1,000,000 micro. SDK exports `formatTestMoney`.

## Pledge transaction signing steps (non-demo)

Chain ids are baked in as public defaults, so health `configured.chain` is true out of the box. The DeepBook SUI_DBUSDC test pool is seeded by an operator margin bid (45 SUI at 0.55 DBUSDC, expires within 3 days of 28 Dec 2026, refreshed by the operator). `POST /api/goals` quotes first and, when the quote is 0 or below the chosen pledge, returns 409 with a plain message, creates no goal and takes no money. Show that message as-is. When the quote fills the same call returns `txKindBytes` and the steps below apply. The swap taker needs a small DEEP balance for the pool fee; the API error says so plainly.

1. `POST /api/goals` returns `txKindBytes` (base64) and the `quote` used. The transaction already contains the DeepBook swap and create_pledge in one transaction, leftovers back to the sender. If `txKindBytes` is null, read `goal.onChain.note` and show it; do not pretend.
2. `POST /api/tx/sponsor` with `{ txKindBytes, sender }` returns `{ bytes, digest }`. Server enforces the move-call allowlist.
3. Sign `bytes` with the Enoki account through its `sui:signTransaction` feature; you need the sender signature over the sponsored bytes.
4. `POST /api/tx/execute` with `{ digest, signature }` returns final digest and explorer link.
5. Read the created pledge object id from the transaction effects, then `PATCH /api/goals/:id` with `{ pledgeId, digest }`. The server reads the object from testnet and verifies type, reader, book, total, milestone shares, deadline and active status against the goal before attaching; a mismatch returns 422 and attaches nothing. Show that message plainly.

Cancel and badge for a signed-in reader, and settle when no server account is configured, return `txKindBytes` the same way; run steps 2 to 4, then `POST /api/goals/:id/reconcile` with `{ digest }` (SDK `reconcileGoal`). The server reads the pledge object and transaction and updates the goal only on verified cancelled or settled chain state. Wrong pledge or digest returns 422 and changes nothing. Repeating reconcile is safe. Do not mark the goal finished from the signing step alone.

Demo goals skip signing: the server demo account places the pledge on testnet in demo test SUI when configured, and the create response already carries pledge id, digest and explorer link.

## Reader heartbeat protocol

- On opening a page: `POST /api/sessions/heartbeat` with `{ goalId, page }`. Never send a word count: the server derives it from the actual book page, and a client-sent count is ignored.
- Every 5 seconds while reading: same, plus `scrollEnd` (true once the end of the page has been in view, use IntersectionObserver on an end marker), `hidden: document.hidden`, `idleSeconds` since last pointer, key or scroll activity.
- Server accumulates active seconds from its own timestamps, caps each gap at 15 seconds, ignores hidden time and idle over 2 minutes. One active page per user; opening another page closes the previous one and marks it skimmed if it did not count.
- Finish page: heartbeat with `action: "complete"`. Response `result.counted` and `result.reason`. A page counts at active time at least 40 percent of the estimate at 230 words per minute (about 47 seconds for a 450-word page), with scroll-to-end, and not when flipping fast (3 or more page changes in 10 seconds is rejected). Show the reason when rejected; it tells the reader how many more seconds.
- Response also carries pagesRead count, skimmedPages, streak. Update progress from it.

## Check-in chat protocol

- Start: `POST /api/checkins` with `{ goalId, milestoneIndex }`. The server refuses with 403 until every page in the milestone was counted as read; the response carries `missingPages` and `skimmedPages`, show them and send the reader back to those pages. The same gate is re-checked on every answer. Returns checkin id, mode (`ai` or `practice`), questions array, and `note` (show it: practice labelling or the AI disclosure). 429 with a retry time if a recent fail is still cooling down. 502 means scoring or question generation failed and nothing was scored; offer retry, never show it as a fail.
- Show one question at a time. 90 second timer per question, 240 when settings.longerCheckinTime is on. Timer is a guide in the UI; do not auto-submit a blank answer.
- Block paste in the answer box (`onPaste` preventDefault) and say why. Answers under 10 characters are rejected by the API.
- Hint button: `POST /api/checkins/:id/answer` with `{ hint: true }`, one hint per question, second request returns 409.
- Answer: `POST /api/checkins/:id/answer` with `{ answer }`. Response is either `nextQuestion` (keep going; `borderline: true` means a close call earned one extra question, show the note) or the final result: passed, percent, reasons, shareMicro, retryAt and retryNote on fail (1 hour, demo 1 minute, fresh questions), practiceNote when practice, and `legs` describing exactly what was recorded (transcript hash, encryption, storage, on-chain record, or which leg is not configured). Show legs plainly.
- Appeal: after a fail, `POST /api/appeals` with `{ checkinId, note }`. Appeal is recorded for human review; retry timer still applies.
- Pass is 60 percent, computed on the server. Practice passes never release a share for a real goal and never mark it passed or pending; say so, and say Lofi is not grading in practice mode.
- Pending payout UI state is required. Final response fields: `milestoneStatus`, `payoutState`, `payoutNote`, `retryPayoutPath`, `mountain`. When `payoutState` is `pending-payout`, show that the reader passed, the share is not counted as returned yet, and offer Retry payout (`POST /api/checkins/:id/retry-payout`, SDK `retryPayout`). Never send them back to redo the check-in. Starting a new check-in for that milestone returns 409 with code `pending-payout` and the retry path. Retry is idempotent and returns 202 while still pending, 200 once passed.
- In demo mode a practice or AI pass against a real demo pledge is recorded on testnet, and only counts as passed once that confirms. The final response `onChain` leg carries the digest and explorer link; show them.
- Reminders use Lofi voice from the API payload. A missed day says "Lofi's waiting at camp". No shaming copy anywhere.

## Voice check-in

- The reader talks with Lofi; typing stays available on every question. Offer both: record button and type-instead toggle, never voice-only.
- Record one answer per question (about two minutes max). Send multipart `audio` to `POST /api/checkins/:id/voice` (SDK `voiceAnswer`), or JSON `{ audioBase64, mimeType }`. Supported: webm, ogg, mp4, mpeg, wav, aac, flac. Over 8 MB returns 413, wrong format 415, empty or too-short transcript 400, AI unavailable 502 or 503. On any of these, keep the typed path open and never show it as a fail.
- Response carries `transcript` (show it so the reader sees what Lofi heard), `followUp: true` when Lofi's next question builds on what they just said, and `nextQuestion`. Final voice answer returns the same result shape as typed, plus `transcript` and `answerModes`.
- Same reading gate, same 60 percent server scoring, same practice rules. Voice needs the AI service; in practice mode without AI, voice is unavailable and typing is the path. Say so plainly.
- Disclose before recording: the recording is sent to the AI provider to transcribe and score, free tier prompts may be used to improve the service, so no personal details in answers. Do not keep recordings in the UI after upload.

## Fair payouts: grace and disputes

- After the final deadline (goal end plus 3 days) a 48-hour grace period runs before settlement. The contract enforces it: settle aborts inside grace. Goal `grace` state drives the countdown UI: final deadline, grace ends, settle opens.
- During grace (and any time before settle) the reader can dispute a milestone result: `POST /api/disputes` with `{ goalId, milestoneIndex, reason, checkinId }` (SDK `openDispute`). Reason at least 10 characters. An open dispute holds settlement locally and on-chain until a person reviews it. Show dispute status and the Lofi copy from the response; no shaming.
- Signed-in readers get `txKindBytes` back: sponsor and sign it like other pledge transactions, then `PATCH /api/disputes/:id` with `{ digest }` (SDK `confirmDispute`) to confirm the on-chain hold. Demo disputes land on-chain directly.
- Reviewer resolution is operator-side, not a reader screen. Uphold pays the share and marks the milestone passed; reject clears the hold and the result stands. Reader sees the outcome in dashboard `disputes` with copy.
- Settle during grace or with an open dispute returns 409 with code `grace-period` or `dispute-hold` and the grace state. Show the message and countdown, not a dead button.
- A pass can still land during grace and during an open dispute, so never tell a reader an earned share is lost while either is open.

## Yeti Expeditions and vouches

- Small groups (cap 8) read the same book, each with their own goal and pledge. Create: `POST /api/expeditions` with `{ bookId, name }`, response carries `inviteCode` for members to share. Join: `POST /api/expeditions/:id/join` with `{ inviteCode }` (seeded expeditions are open). Leave: `POST /api/expeditions/:id/leave`; leaving never touches the reader goal or pledge.
- Vouch: `POST /api/expeditions/:id/vouch` with `{ goalId, milestoneIndex, note }` for a fellow member milestone. Once per member per milestone, never self, members only. Response returns `vouchCount` and the unchanged `milestoneStatus`.
- Show vouches as support at the camp: dashboard goals carry `vouches` and `vouchNote`. Copy must say a vouch supports the AI check-in; it does not replace it, pass the milestone, or move money. Never present vouch count as a score or payout signal.

## Uploaded material and group reading

- Upload: `POST /api/materials` multipart with `file` (PDF, EPUB, DOCX or text, up to 4MB), optional `title`, and `rightsConfirmation` set to "true". The checkbox copy is exact: "I have the right to share this material with my group in Kanji." Without it the upload is refused. Show that refusal plainly.
- The server splits the file into pages with server word counts. Scanned PDFs are read with text recognition (up to 30 pages); the response `ocr` flag and `ocrNote` must show so readers know names and numbers can be misread. Upload can take a while: show progress and never claim success before the response.
- Storage copy: Seal-encrypted on Walrus; only the owner and members of a group it is shared with can open it. `GET /api/materials` lists mine and shared; `GET /api/materials/:id/pages?from=&count=` reads pages; `GET /api/materials/:id/download` returns the original file for owner and members only.
- Solo goal on an upload: `POST /api/goals` with `{ materialId, pledgeDollars, milestoneCount, days }`. Reader, heartbeat, check-in (voice and typing) work exactly like library books; Lofi questions come from the uploaded pages.
- Group create: `POST /api/expeditions` with `{ materialId or bookId, name, pledgeDollars, pagesPerSession, days, endDate, milestoneCount }`. Creator sets material, schedule and pledge amount. Invite: `POST /api/expeditions/:id/invite` mints a code; join with `{ inviteCode }`; decline with `PATCH /api/expeditions/:id/invite`. Share existing upload to a group: `POST /api/materials/:id/share` with `{ expeditionId }` (owner only).
- Group goal: `POST /api/goals` with `{ expeditionId }` inherits material, schedule and pledge amount. Copy must say each member locks their own pledge and one person missing does not affect anyone else's money. Unfinished shares go to the real Lofi Foundation address; testnet money is fake.
- Progress: `GET /api/expeditions/:id` returns member progress (pages counted, milestones, mountain, vouches) for members only. No money amounts, no ranking by money.
- Creator removes a member: `POST /api/expeditions/:id/members` with `{ userId }`. Leaving or removal closes material access; the pledge is untouched. Say so in the confirm copy.
- Report and remove: `POST /api/materials/:id/report` and group report `POST /api/expeditions/:id` with `{ action: "report", reason }`. Owner removes own material with `DELETE /api/materials/:id`. Reported material stays readable until removed; removed material returns 404 and reading closes with the pledge-rules message. Show report and remove options on material and group screens.

## Reading journal

- Private notes the reader owns: `GET /api/journal` lists metadata only, `POST /api/journal` with `{ title, text }` saves, `GET /api/journal/:id` returns decrypted text for the owner session only, `DELETE /api/journal/:id` deletes, `GET /api/journal?export=1` exports all notes decrypted for the owner.
- Notes are Seal-encrypted under the reader identity and stored on Walrus; show the storage label from the response. Another reader gets 404, never the note.
- UI: journal list, write note (optionally from the reader screen), read note, delete with confirm, export. Copy: Lofi does not read your journal. No sharing toggle exists; do not invent one.

## Errors and not-configured states

- All errors are `{ error: string }` with a plain message safe to show. SDK throws `KanjiApiError` with status.
- 403 reading gate (check-in before the milestone pages were counted, with missingPages) or faucet address not yours. 422 pledge object did not verify against the goal, nothing attached. 401 sign in first. 404 not found or not yours (ownership is enforced; other users' goals look like 404). 409 state conflicts (already passed, pending payout with retry path, cancel window closed, hint used, swap cannot fill, final deadline not reached, settle blocked by pending payout). 429 rate limited or check-in cooldown, with retryAfterSeconds where relevant. 502 upstream failed (book fetch, AI, faucet, sponsoring, on-chain leg), retryable, never a user fail. 503 not configured (Google sign-in, sponsored transactions, demo or verifier account).
- `GET /api/health` reports configured booleans plus public chain ids, never secret values. Build the status panel from that, including the real charity address. The root route is the landing page.
- Faucet: `POST /api/faucet` with no address needed; test money goes only to the signed-in reader own address (demo account for demo users), never an arbitrary address. Rate limited per account and connection. Returns the plain note that test money is fake.

## Endpoint reference with examples

Create goal request: `{ "bookId": "alice", "pledgeDollars": 10, "milestoneCount": 4, "days": 14 }`
Demo goal request: `{ "bookId": "yellow-wallpaper", "pledgeDollars": 5, "milestoneCount": 2, "demo": true, "demoMinutes": 10 }`
Demo create goal response (trimmed): `{ "goal": { "id": "...", "bookTitle": "The Yellow Wallpaper", "pledgeMicro": 5000000, "milestones": [{ "index": 0, "startPage": 1, "endPage": 7, "shareMicro": 2500000, "deadline": "...", "status": "open" }], "finalDeadline": "...", "demo": true, "onChain": { "onChain": true, "pledgeId": "0x...", "digest": "...", "explorer": "https://suiscan.xyz/testnet/tx/...", "coinType": "0x2::sui::SUI", "amountRaw": "3000000", "note": "Demo pledge is on testnet: 3000000 mist of demo test SUI, placed directly with no swap. Test money is fake." } }, "txKindBytes": null, "quote": null, "onChain": { "onChain": true, "pledgeId": "0x...", "digest": "...", "explorer": "...", "note": "..." }, "rules": { "cancelWindowHours": 24, "finalDeadlineDaysAfterGoalEnd": 3, "demoGraceMinutes": 5, "testMoneyIsFake": true } }`
Signed-in create goal while the test pool has no buyers: HTTP 409 `{ "error": "There are no buyers for SUI in the test pool right now, so this pledge cannot be placed. No money was taken. Try the demo, or try again later." }` and no goal is created.

Heartbeat request: `{ "goalId": "...", "page": 3, "scrollEnd": true, "hidden": false, "idleSeconds": 2, "action": "complete" }` (no word count; the server derives it from the book text)
Heartbeat response: `{ "activeSeconds": 52, "scrollEnd": true, "result": { "counted": true, "reason": "counted", "threshold": 46.9 }, "pagesRead": 3, "skimmedPages": [], "streak": 1 }`

Start check-in response: `{ "checkin": { "id": "...", "mode": "practice", "demo": true, "questions": ["..."], "totalQuestions": 3 }, "aiConfigured": false, "note": "AI is not configured on this deployment. These are offline practice questions from the text. In demo mode a pass is recorded on testnet against the demo pledge when one exists." }`

Final answer response: `{ "checkinId": "...", "passed": true, "percent": 83, "reasons": ["..."], "mode": "practice", "demo": true, "shareMicro": 2500000, "legs": { "transcriptHash": "...", "onChain": "true", "seal": "transcript encrypted", "walrus": "encrypted transcript stored, blob ...", "recordPass": "recorded on testnet, transaction ...", "recordPassDigest": "...", "recordPassExplorer": "https://suiscan.xyz/testnet/tx/..." }, "onChain": { "onChain": true, "digest": "...", "explorer": "...", "pledgeId": "0x...", "transcriptBlobId": "..." }, "goal": { } }`

Full request and response types for every endpoint are in `client/index.ts`. That file is the contract; if it and this brief disagree, the SDK types win and the brief should be fixed.


## Build status for wiring

The earlier five fix-first items are done: reading gate, server word
count, on-chain pledge verification, demo caps with signed-in users kept
out of demo pledging, and zkLogin verification with a real Sui client.
Pending payout with retry, cancel/settle reconcile, fail-closed cron,
the Lofi companion model, legal pages, and full account setup (Enoki,
Google OAuth in production, Gemini, Supabase Postgres) are live. This
update adds the 48-hour grace and dispute hold in the contract, voice
check-in with Lofi follow-ups, Yeti Expedition vouches, the private
Seal/Walrus reading journal, and group reading with uploaded material
(Seal access rule on-chain, OCR for scans, invites, progress, report
and remove). Still open externally: DeepBook DBUSDC
liquidity (operator-seeded margin bid, refreshed every 2 days in CI,
see README) and the demo video. Fan-made artwork of Lofi, created for the CLAY III hackathon. Shay's screens and logo are wired
and live; see docs/FRONTEND-AUDIT.md. Live Google sign-in through Enoki zkLogin is
proven end to end (27 Dec 2026, address in chain/evidence-api.json
zkloginProof); wire the same Enoki flow into the screens.

## Lofi personality on screens

Full bible: docs/PERSONALITY.md. Place Lofi lines from API fields
(dashboard companion.line, goal mountain.lofiLine and mountain.campName,
reminder title and message) as companion speech, not system alerts:
onboarding at basecamp, pledge setup beside the plain disclosure,
check-in as campfire conversation, missed day as "Lofi's waiting at
camp", pending payout and dispute as held place, summit as celebration.
Tone: warm, patient, quietly funny, never shaming, never comparing
readers, no gas, token, bet or gambling words outside the exact
tagline and the no-LOFI-token disclosure. Fan-made artwork of Lofi, created for the CLAY III hackathon.
Expedition screens show classmates' lanterns (progress and vouches),
never money ranking.

Withdraw: `POST /api/wallet/withdraw` {coin:"sui"|"dbusdc",amount,to} validates address, amount, decimals, own-address and free balance, then returns txKindBytes built from the reader's own coins for a signed-in reader; sponsor, sign, execute (self-paid fallback if sponsoring fails), then `POST /api/wallet/withdraw/confirm` with the digest. Confirm verifies on testnet that the digest succeeded and paid the exact amount, address and coin before recording it; balance and pill refresh and the withdrawal lists in Transactions with its explorer link. Demo shared account is refused plainly. Locked pledge shares are not free balance and cannot be withdrawn. Live proof: 0.01 test SUI https://suiscan.xyz/testnet/tx/5TyiBJURu852zw1HUpBAQ86g89m3TPNg7gVQtriSf8Lp and 0.01 DBUSDC https://suiscan.xyz/testnet/tx/5mzk32eY8c1uDNd5e9zjcTTL8R3BXctNQ7iWQx9L8vcV

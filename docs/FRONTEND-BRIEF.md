# Kanji frontend brief

Tagline: "Bet on yourself. Rebuild your reading habit with the Yeti." Inside the app and submission say "pledge", not "bet" or "gambling", apart from that tagline as given.

Backend is API-only. App screens and design are Shay's. No Lofi artwork or logo is supplied or may be used without asking the Lofi team first. This brief plus `client/index.ts` (typed SDK, no UI) should make wiring mechanical.

## Copy constraints (hard rules)

- The words wallet, gas and token never appear in UI copy, in any case. Also avoid them in component names where easy.
- Wherever pledging is shown, say plainly: test money is fake, it has no real value.
- Check-in screen must disclose: answers are sent to the AI provider to score, and on the free tier the provider may use prompts to improve its service, so no personal details in answers. The API returns this text in `note`; show it.
- No em dashes in user-facing copy. No Lofi artwork or logo without asking the Lofi team first. Lofi is present as the named reading companion in copy and API state, not as copied artwork. There is no LOFI token.
- Never claim on-chain, AI-graded, or stored when the API says otherwise. Every such state is labelled in responses (`onChain.onChain` true or false with digest and explorer link, `onChain.note`, `mode`, `legs`, health `configured`). Show those labels. When health `charityIsPlaceholder` is true, do not present the charity address as the Lofi Foundation address.
- Leaderboard shows streaks only, never money. Opt-in only.

## Auth: what the client must do

Demo: `POST /api/auth/demo` sets an httpOnly session cookie. Done.

Google via Enoki (only when health says enokiPublic and googleClient are true; otherwise show a plain not-configured notice plus demo entry):

1. Call the Enoki registration helper from `@mysten/enoki` with `apiKey: NEXT_PUBLIC_ENOKI_PUBLIC_KEY`, a `SuiGrpcClient` testnet client, `network: "testnet"`, `providers: { google: { clientId: NEXT_PUBLIC_GOOGLE_CLIENT_ID, redirectUrl: location.origin } }`. It returns an object keyed by provider; take its `google` entry as the account provider below. Warn the user a popup may appear before triggering it.
2. Connect: `google.features["standard:connect"].connect()` gives accounts with address.
3. `POST /api/auth/challenge` returns `{ message }`.
4. Sign it: `google.features["sui:signPersonalMessage"].signPersonalMessage({ message: new TextEncoder().encode(message), account })`.
5. `POST /api/auth/enoki` with `{ address, signature }`. Server verifies the signature against the address before creating the session. An address alone is never trusted.
6. `POST /api/auth/logout` clears the session. `GET /api/me` is the session check (401 when signed out).

## Screens and their data

- Landing / sign-in: tagline above, `GET /api/health` for the configured/missing panel. Google button only when configured, demo entry always. Test money fake disclosure.
- Library: `GET /api/books?q=&category=` returns books with approxPages, approxMinutes, wordCountLabel "approximate", categories, licenceNote. Search, category filter, length and reading time display are client-side from that.
- Book page: `GET /api/books/:id/pages?from=1&count=1` for first page, totalPages, source label, licence. Link to goal setup and demo setup.
- Goal and pledge setup, then confirmation rules screen: fixed pledge choices 5, 10, 20 test dollars; milestone count; days, or demo minutes. Confirmation must show the API `disclosure` object clearly before pledging: equal split with rounding remainder in the last share, each confirmed pass earns its share back, unfinished shares go to the Lofi Foundation after the final deadline (goal end plus 3 days), cancel full refund within 24 hours if nothing passed, what can be lost is the unpassed shares and nothing else, test money is fake, no LOFI token. If `disclosure.charityIsPlaceholder` is true, label the address a placeholder, never the real Lofi Foundation address. Then `POST /api/goals`.
- Reader: pages from `GET /api/books/:id/pages`, heartbeat protocol below, font size, dark mode, bookmarks and resume via `PATCH /api/goals/:id` (`currentPage`, `bookmark` toggles), skimmed pages list from goal or heartbeat response.
- AI check-in chat with Lofi the Yeti as companion: protocol below. Practice mode must say Lofi is not grading.
- Dashboard: `GET /api/dashboard` (tagline, streak, badges, locked/returned/charity/pendingPayout totals in micro units, goals with progress, mountain state and nextDeadline). Mountain: confirmed milestones are camps reached, pending payout camps do not move Lofi yet, all confirmed is summit. Show `mountain.label` or your design equivalent. Cancel, settle and badge buttons call their endpoints and show the returned `note` plus the `onChain` leg (digest and explorer link when it landed). When a response carries `txKindBytes`, run the sponsor and sign steps below; the goal is not cancelled, settled or badged until that lands.
- History and badges: `GET /api/history`, `GET /api/badges`. Completion badge is the summit badge.
- Settings: `GET/PATCH /api/settings` (reminders, leaderboardOptIn, longerCheckinTime, darkReader, fontSize, name). Delete my data: `DELETE /api/me`, confirm first, show returned note that public test network records stay.
- Clubs are Yeti expeditions climbing together: `GET /api/clubs`, `POST /api/clubs/:id/join`.
- Streak board: `GET /api/leaderboard`.
- Share card: `GET /api/goals/:id/share` returns card data; rendering and copy-link are frontend.
- Demo entry: demo sign-in, then goal setup with demo true and minute deadlines. One active demo goal per user, with daily caps per user and connection; a 429 explains the cap, show it and offer finishing the active demo goal first. Label demo everywhere, and show onChain.note. On a demo deployment the pledge is real on testnet in a small amount of demo test SUI, placed directly with no swap; say exactly that, with the digest and explorer link from the response.

Money is always micro units in the API: 1 test dollar = 1,000,000 micro. SDK exports `formatTestMoney`.

## Pledge transaction signing steps (non-demo)

Chain ids are baked in as public defaults, so health `configured.chain` is true out of the box. The DeepBook SUI_DBUSDC test pool currently has no bids, so the swap cannot fill: `POST /api/goals` quotes first and, when the quote is 0 or below the chosen pledge, returns 409 with a plain message, creates no goal and takes no money. Show that message as-is. When the pool has buyers again the same call returns `txKindBytes` and the steps below apply.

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

## Errors and not-configured states

- All errors are `{ error: string }` with a plain message safe to show. SDK throws `KanjiApiError` with status.
- 403 reading gate (check-in before the milestone pages were counted, with missingPages) or faucet address not yours. 422 pledge object did not verify against the goal, nothing attached. 401 sign in first. 404 not found or not yours (ownership is enforced; other users' goals look like 404). 409 state conflicts (already passed, pending payout with retry path, cancel window closed, hint used, swap cannot fill, final deadline not reached, settle blocked by pending payout). 429 rate limited or check-in cooldown, with retryAfterSeconds where relevant. 502 upstream failed (book fetch, AI, faucet, sponsoring, on-chain leg), retryable, never a user fail. 503 not configured (Google sign-in, sponsored transactions, demo or verifier account).
- `GET /api/health` and `GET /` report configured booleans plus public chain ids, never secret values. Build the status panel from that, including the charityIsPlaceholder flag.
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

The earlier five fix-first items are done in main 38780ab: reading gate,
server word count, on-chain pledge verification, demo caps with signed-in
users kept out of demo pledging, and zkLogin verification with a real Sui
client. This update adds pending payout with retry, cancel/settle
reconcile, fail-closed cron, and the Lofi companion model. Still open
externally: DeepBook liquidity, the real Lofi Foundation address,
database and key setup, and Shay's screens, logo and demo video.

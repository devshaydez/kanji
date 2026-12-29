# Kanji frontend audit: prototype, supplied zip, backend

Date: 27 Dec 2026, updated 29 Dec 2026 (onboarding name step, wallet claim/withdraw, Ask Lofi, blur motion, Telegram reminders, 170 tests). Visual truth: Shay's prototype HTML (title "Kanji,
lock a pledge and finish the book", h1 the exact tagline) and the
supplied Next.js zip. The zip's markup, classes, colours, fonts and
assets are preserved as given; every demo data path behind them was
replaced with the real API in this repo. API routes are untouched.

Root route: `app/route.ts` (JSON) conflicted with the landing
`app/page.tsx`, so the JSON root was removed. Health and root info
live at `GET /api/health`; the SDK `root()` now calls it. Privacy and
terms pages are unchanged.

## Alignment table

| Page | Prototype | Zip | Backend | Status | Fix |
| --- | --- | --- | --- | --- | --- |
| Landing `/` | Hero, story cards, the deal, free books, two paths, footer | Same sections as components | `GET /api/books`, `GET /api/me` for sign-in state | Wired | Free books from the API catalogue; closing "Upload your material" pointed at a missing `/coming-soon`, now `/materials`; "demo money" copy swept to "test money is fake" |
| Sign-in `/signin` | Google dialog, loading, failed retry | Fake sign-in, first attempt always failed | `GET /api/health`, Enoki Google flow, `POST /api/auth/demo` | Wired | Real Enoki connect, challenge, signature, session; popup and emailed-code warning before the tap; demo entry always offered; not-configured notice when health says so |
| Onboarding `/onboarding` | Name, genres, reading days, session length, reminder, pledge rules | Name and picks in localStorage | `PATCH /api/settings` | Wired | Shown once after first sign-in (`onboardingCompleted`); set your name first, then interests, days, length and reminder saved to the account; dashboard greets by name; rules step carries the real Lofi Foundation charity address, no LOFI token, and the AI disclosure |
| Wallet `/wallet` | Balance, claim, withdraw, transactions | n/a, added 28 to 29 Dec | `GET /api/wallet`, `POST /api/faucet`, `POST /api/wallet/withdraw` and confirm | Wired | Total test dollars at the live quote, instant claim about 10.5 test SUI from a 200 test SUI pool with hourly refill, withdraw free test SUI/DBUSDC to a Sui testnet address with on-chain confirm, locked shares cannot be withdrawn, demo account refused plainly |
| Ask Lofi | Reading help chat, quick actions, book and pace cards | n/a, added 28 Dec | Ask Lofi API | Wired | Reading and app scope only, server-enforced; cannot pass check-ins or move money |
| Library `/library` | Search, category chips, continue reading, shelves | Static 18-book list, local "current" | `GET /api/books?q=&category=`, `GET /api/me` goals | Wired | Server search and category filter; continue reading from the active goal; licence note shown; upload copy updated to the real limits |
| Book `/books/[slug]` | Cover spin, about, preview, set goal, read without pledge | Static data, invented chapters | `GET /api/books/:id/pages?from=1&count=1` | Wired | Approximate pages and hours from the API, real first-page preview, source and licence labels, continue-reading state from the account goal |
| Goal `/books/[slug]/goal` | Setup, amount, review, locking, locked, failed | Local balance, any amount, fake locking | `POST /api/goals`, sponsor, sign, execute, attach | Wired | Fixed 5, 10, 20 test dollars only; disclosure shown before pledging with the real Lofi Foundation address; demo minutes for demo accounts; signed-in pledges sponsor, sign and attach with server verification; failures show the API message |
| Reader `/books/[slug]/read` | Paper page, contents, bookmarks, light and dark, camp track, pause overlay | Local book JSON, 8-second local timer | Pages API, heartbeat protocol, `PATCH /api/goals/:id`, settings | Wired | One server page at a time; heartbeat every 5 seconds with scroll-to-end, hidden and idle reporting; server decides counted pages and says why not; bookmarks, resume, font size and dark reader saved through the API; contents lists real camps and bookmarks; skimmed pages named |
| Check-in `/books/[slug]/check-in` | Voice or type, hint, pass, fail, dispute, summit, missed previews | Local questions and local grading, preview buttons | `POST /api/checkins`, answer, hint, voice, appeal, disputes, retry payout | Wired | Server questions and 60 percent scoring; 90 or 240 second guide timer with no blank auto-submit; paste blocked; recorded voice answers with transcript shown; practice mode labelled as not grading; pending payout offers retry, never a redo; preview-only states removed |
| Dashboard `/dashboard` | Stats, next camp, goal detail, cancel | Local pledge and balance | `GET /api/dashboard`, cancel, settle, badge, reconcile, share | Wired | Real totals including pending payout, mountain label and Lofi line from the API, grace countdown, disputes and vouches shown, cancel, settle and badge sign and reconcile before counting as done, share card copied from the API |
| Expeditions `/expeditions` | Create, join by code, mountain, vouch, invite, leave | Local crew with demo members | Expeditions API: create, invite, join, decline, leave, vouch, progress, remove, report | Wired | Real groups with schedule and pledge terms; join by invite code; member progress on the mountain with no money ranking; vouch copy says it supports, never replaces, the check-in; creator can remove members; leaving closes material access and leaves the pledge untouched; group goal locks through the same goal flow |
| Materials `/materials` | Upload, rights checkbox, group create, invite, join, report | In-memory uploads, local group and balance | Materials API: upload, pages, share, report, remove, download; group expeditions | Wired | Exact rights confirmation text; OCR note shown for scans; encrypted storage copy; solo goal, group create and share to an expedition; download for owner and members; report and remove wired |
| Journal `/journal` | Note list, write, read, delete | localStorage notes | Journal API: list, add, read, delete, export | Wired | Encrypted notes from the API, storage label shown, delete with confirm, export downloads the decrypted journal; copy says Lofi does not read it |
| History `/history` | Check-in records and badges | localStorage history | `GET /api/history`, `GET /api/badges` | Wired | Real goals, check-ins with scores, badge catalogue and streak |
| Leaderboard `/leaderboard` | Streak rows, join and leave | Demo rows | `GET /api/leaderboard`, settings opt-in | Wired | Opt-in streaks only, never money |
| Settings `/settings` | Profile, reminders, reading, privacy, sign out, delete | localStorage prefs, fake delete | `GET` and `PATCH /api/settings`, faucet, logout, `DELETE /api/me` | Wired | Name, reminders and reminder kinds, genres, reading days, session length, reminder time, extra time, cream paper, leaderboard and text size saved through the API; test money faucet with the fake-money note; sign out clears the real session; delete shows the public test network note before confirming |
| Error and not found | Offline and error bars | Error page only | n/a | Wired | Error page with retry and landing link; not-found page added in the same gate style; offline bar kept from the zip |

## Book slug reconciliation

The API catalogue is authoritative. Zip slugs that differ redirect to
the API id: `alices-adventures-in-wonderland` to `alice`,
`the-art-of-war` to `art-of-war`,
`the-adventures-of-sherlock-holmes` to `sherlock`,
`the-time-machine` to `time-machine`, `the-war-of-the-worlds` to
`war-of-the-worlds`. Ten supplied covers map to API books. Eight zip
books are not in the API catalogue (Franklin, The Prince, Walden, Oz,
Peter Pan, Persuasion, A Room with a View, Douglass) and are not
listed, because the backend cannot serve or pledge them. The other eight API books (Great Expectations, Moby Dick, Jane
Eyre, Dorian Gray, Heart of Darkness, The Yellow Wallpaper, The
Metamorphosis, Siddhartha) each carry their own public-domain
Project Gutenberg cover, so all 18 books have distinct covers and
the mountain art is never a book cover.
The zip's 18 local book JSON files were not copied in; reading text
comes from the API.

## Copy and rules sweep

- Tagline exact, and only there does the word in it appear. Everywhere
  else the app says pledge. The one other allowed use is the
  no-LOFI-token disclosure.
- No gas or token words in UI copy. Wallet is used only for the
  wallet screen and pill Shay asked for on 28 Dec 2026; Lofi's own
  lines still never say it.
- Test money is fake is stated on the landing, sign-in, book, goal,
  reader camp overlay, check-in, dashboard, expeditions, materials
  group create and settings.
- The real Lofi Foundation address is shown before pledging and in
  goal details, driven by the API disclosure, with the testnet note
  that no real value reaches the foundation in this demo.
- No em dashes in UI copy. No local money, session, grading, upload or
  preference state remains: onboarding picks, reminder kinds, reading
  days, session length and reminder time save to the account through
  the API; sessionStorage holds only the post-sign-in return path.
- Animated Lofi: the climb uses Shay's supplied 45-frame walk sheet on
  his supplied mountain, standing at the current camp on load and
  walking camp to camp when a milestone passes. His trail position is
  the API trailPercent. Watch Yeti climb walks the route; reduced
  motion is respected.
- Page motion: screens blur in on enter, blur out on exit, and
  sections blur in and pop up on scroll reveal. Opacity, filter and a
  small translate only, no layout shift; reader and check-in excluded
  from reveal; `prefers-reduced-motion` disables all of it.
- Static-state sweep: landing deal shows the signed-in reader's real
  goal or a labelled example with chosen pledge and camps; landing and
  picker book lists come only from the live catalogue; upload limits
  come from the materials API; goal setup camps, sessions and dates
  recompute from the reader's pace and days.
- Logo rule: one logo or yeti mark per screen. The AppShell header
  logo is opt-in only where no companion, climb, avatar or gate mark
  is present; the landing hero, goal-locked and journal screens no
  longer repeat it.
- Artwork: Fan-made artwork of Lofi, created for the CLAY III hackathon.

## PWA, icons, share

Manifest at `/manifest.webmanifest`, theme colour `#08061a` from the
design tokens, icons generated by padding the supplied logo onto the
ink background: 192 and 512 PWA icons, 180 apple icon, and a square
512 submission logo at `/logo-square.png`. Favicon and share image
(hero art) are set in the root metadata.

## Screenshots

Prototype and implemented app at mobile 390 and desktop 1440 for
landing, library, reader, check-in and dashboard, captured with
headless Chromium against the production build with a demo session and
demo goal, saved under `~/workspace/kanji-build/screenshots/`. No page
scrolls sideways at either width (scrollWidth equals innerWidth on
every capture). The landing matches the prototype hero at both sizes.

## Verification

- `npm run typecheck`, `npm test` (170 tests across 24 files), `npm run build`: green.
- Bundle secret scan: no private env names or secret values in
  `.next/static`; the only hit is the bech32 prefix string inside the
  Sui SDK.
- Live on https://kanji-yeti.vercel.app (production deployment of
  commit 00856aa): landing HTML with the exact title and tagline,
  `/api/health` ok on Postgres with Enoki and Google configured and
  the real charity address, `/api/books` 18 books, sign-in,
  library, dashboard, book, reader and check-in routes 200, old zip
  slug redirects, manifest, icons, privacy and terms 200.
- Live demo verification through the API cookie: demo sign-in, demo
  goal on The Yellow Wallpaper placed on testnet
  https://suiscan.xyz/testnet/tx/66evm8dToj1Vfuucu2EUeSane5kY2F8YfzAJCykusvhJ
  then cancelled on testnet
  https://suiscan.xyz/testnet/tx/6DaJv4VnDHjEscxyNgcUC87LUa1aEZoCb7SkkRzszRUr
  with the dashboard showing the refund. Labelled verification data,
  test money fake.

## Gaps and residuals

- Fan-made artwork of Lofi, created for the CLAY III hackathon.
- The Lofi Foundation address is the real one, repointed on-chain.
- Signed-in pledge signing needs the reader's own Google approval in
  the popup; it cannot be exercised headlessly. The Enoki sign-in leg
  itself was proven live on 27 Dec 2026.
- DeepBook liquidity is operator-seeded and expires within days; when
  the quote cannot fill, goal creation returns the plain API message
  and takes no money.
- All 18 catalogue books have distinct covers; a test pins this.


## Book preview story starts (all 18)

Preview and reader page 1 strip licence, title, edition, contents and preface front matter in display; stored Walrus copy unchanged. First story line per book:

| Book | Preview starts |
|---|---|
| pride-and-prejudice | It is a truth universally acknowledged |
| alice | Alice was beginning to get very tired |
| frankenstein | You will rejoice to hear that no disaster |
| sherlock | To Sherlock Holmes she is always the woman (anchor: she is always) |
| dracula | 3 May. Bistritz |
| great-expectations | My father’s family name being Pirrip |
| moby-dick | Call me Ishmael |
| treasure-island | Squire Trelawney, Dr. Livesey |
| jane-eyre | There was no possibility of taking a walk that day |
| time-machine | The Time Traveller (for so it will be convenient |
| war-of-the-worlds | No one would have believed in the last years |
| meditations | From my grandfather Verus I learned |
| art-of-war | Sun Tzu said: The art of war is of vital importance |
| picture-of-dorian-gray | The studio was filled with the rich odour of roses |
| heart-of-darkness | The Nellie, a cruising yawl |
| yellow-wallpaper | It is very seldom that mere ordinary people |
| metamorphosis | One morning, when Gregor Samsa woke |
| siddhartha | In the shade of the house, in the sunshine of the riverbank |

Logo: original supplied logo restored in prototype placement including top header. Climb uses Shay final 45-frame walk sheet on canvas over the traced lantern PATH: placed at the current camp on load, walks to the next camp on a passed milestone, whole step cycles ending on the standing frame, no demo loop in the app, no 2D SVG character in app UI. Mountain checkpoints follow the goal: count, positions, pages and dates recompute from pace, reading days, end date and pledge (2 to 10, stepper override in setup), dense mountains use one-line labels, and Watch Yeti climb walks checkpoint to checkpoint resting about 700ms at each camp with its label highlighted, ending at the summit in preview or Lofi's live place on a real goal.

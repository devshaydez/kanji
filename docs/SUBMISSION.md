# Kanji submission pack (CLAY III, Lofi x Sui, AI product track)

Each answer below is its own copy-ready block. Fill the bracketed fields
before submitting. Do not submit until the demo video link exists and the
frontend status line still matches reality.

## Title

```
Kanji
```

## One-line pitch

```
Bet on yourself. Rebuild your reading habit with the Yeti. Kanji lets you pledge test money to finish a book and earn it back by proving, in a short discussion with Lofi, that you actually read each part.
```

## Description

```
Kanji is a reading pledge app for people rebuilding a reading habit with Lofi the Yeti as reading companion. You sign in with Google, set your name, interests and reading days once, claim free test funds in the wallet, pick a free public-domain book, set a goal, and pledge an amount that locks on Sui testnet. Free wallet balance can be withdrawn to a Sui testnet address at any time; locked shares cannot. The pledge splits equally across milestones. You read inside the app while the server times each page, so skimming and rapid flipping do not count. At each milestone you discuss what you read with Lofi, who scores accuracy, detail and consistency without shaming. A passed check-in becomes pending payout and counts as returned only when the Move contract confirms it, with a retry path if that call fails. Each confirmed milestone moves Lofi one camp up the mountain. Miss the final deadline, and only the unfinished shares go to the Lofi Foundation, shown clearly before pledging. Cancel within 24 hours for a full refund if nothing has passed. Finish the book for the non-transferable summit badge and a shareable completion card. Clubs climb together as Yeti expeditions, and readers can upload their own PDF, EPUB, DOCX or text material (rights confirmation required, scanned PDFs read with text recognition), Seal-encrypted on Walrus with an on-chain access rule so only the owner and their group can open it. A group creator sets the material, schedule and pledge amount; each member locks their own pledge, so one person missing never touches anyone else's money. There is no LOFI token.

Books live on Walrus testnet (18 Project Gutenberg titles uploaded and served through the API). Check-in transcripts are Seal-encrypted, stored on Walrus, and only a hash goes on-chain. Sign-in is Google through Enoki zkLogin, and the interface never shows account or fee mechanics. Test money is fake and everything runs on testnet.

Current state, stated plainly: the full app is live at https://kanji-yeti.vercel.app. Shay's supplied frontend is wired to the backend, Move contracts, Walrus library and Seal transcripts, proven with testnet transactions and a live demo cycle through the screens.
```

## Links

```
Live API health: https://kanji-yeti.vercel.app/api/health
GitHub repo: https://github.com/devshaydez/kanji
Demo video: [add YouTube link, 3 to 5 minutes]
```

## Sui package ID

```
0xb90358068c7ba95623d20a1d8e22e5ce9a6c37b702863bcdddd49ddb7878a595
```

## Proof links

```
Package publish: https://suiscan.xyz/testnet/tx/69g3BNjTzqfAusngjxRHZ6NarvMwTjMnRjtTtti2ra2E
Material access created: https://suiscan.xyz/testnet/tx/EU6znKERwzCRzsUwV5WKMtQy4v9wCHuwiYFaJShzbZMK
Pledge created through the API: https://suiscan.xyz/testnet/tx/6fceEL6t3B1UaNs43h5B5diNJhzBZkVE4HeABy2Ar4qN
Milestone pass paid back: https://suiscan.xyz/testnet/tx/FNZWGLuFjvhpXjM269oFyaxioXfLtxSn2Z6FNT1pjGkK
DeepBook swap: https://suiscan.xyz/testnet/tx/26EYruwF53HTwWzZC1MD7eyTkHkVc3zEHwts7AwjwBj4
Wallet withdraw, 0.01 test SUI: https://suiscan.xyz/testnet/tx/5TyiBJURu852zw1HUpBAQ86g89m3TPNg7gVQtriSf8Lp
Wallet withdraw, 0.01 DBUSDC: https://suiscan.xyz/testnet/tx/5mzk32eY8c1uDNd5e9zjcTTL8R3BXctNQ7iWQx9L8vcV
```

## What is built

```
Move package v3 on Sui testnet with 43 passing unit tests: pledge, pass, 48-hour grace, dispute hold, reviewer resolve, cancel, extend, settle, badge, Seal transcript and journal policies, and the uploaded-material access rule (owner and members only, removed member and removed material denied).
API backend live on Vercel with 172 passing tests: library, uploaded material with rights confirmation and OCR for scans, group reading with invites, schedule, independent pledges, progress and vouches, goals, server-timed reading, Lofi voice and text check-ins with pending-payout retry, disputes with human review, private Seal/Walrus journal, report and remove, cancel and settle reconcile, withdraw free test SUI or DBUSDC balance to a Sui testnet address, dashboard mountain state, streak leaderboard, fail-closed hourly Telegram and web-push reminder check (GitHub Actions, daily Vercel cron backstop) with one-time connect links, /stop, missed-reading-day nudges in the reader local time, marked sent only after Telegram accepts, delete-my-data. Enoki, Google OAuth, Gemini and Supabase Postgres configured live, and live Google sign-in through Enoki zkLogin proven end to end on 27 Dec 2026 (address 0x10883d3e11ca80947aafb8272f96848455d26e013bda029efbe8d2ded3551aec, auth google-enoki, demo false).
18 Gutenberg books on Walrus testnet, served with source labels, expiry recorded.
Seal-encrypted transcripts on Walrus, hash only on-chain, wrong signer denied in testing.
Demo mode with minute-scale deadlines that runs the full cycle on testnet.
Typed client SDK, a frontend brief, and the wired consumer app itself: landing, sign-in, one-time onboarding (name, interests, reading days, session length, reminder, terms), library, goal and pledge, reader, check-in, dashboard, wallet with instant claim from a 200 test SUI pool and withdraw to a Sui testnet address, Ask Lofi, expeditions, materials, journal, history, leaderboard and settings, audited in docs/FRONTEND-AUDIT.md. Screens blur in on enter, blur out on exit, and sections blur in and pop up on scroll, with reduced-motion respected.
```

## Known limits

```
The DeepBook SUI_DBUSDC test pool had no bids and DBUSDC has no faucet, so we seeded liquidity ourselves: borrowed DBUSDC from the DeepBook margin pool against faucet SUI collateral and placed a 45 SUI bid at 0.55 DBUSDC (operator-seeded testnet liquidity, labelled as such, margin orders expire within 3 days). A real 1 SUI to 0.55 DBUSDC swap and a 0.5 DBUSDC pledge landed on testnet. Demo pledge proof ran in demo test SUI, labelled as such.
The charity address is the real Lofi Foundation Sui address 0xb1a99b2135e594ed62506352a79362a146dda11398cacb187cb42533b66ce69c, repointed on-chain in the pledge Config. This deployment is testnet, so settled shares are fake test money and no real value reaches the foundation in the demo; on mainnet the same routing would send real funds there.
Google sign-in, Enoki sponsoring and Gemini grading need their free keys set in env. Without them the API says so and check-ins run in labelled practice mode.
Uploads are capped at 4MB by the free hosting request limit, and scanned PDF text recognition is capped at 30 pages. Fan-made artwork of Lofi, created for the CLAY III hackathon. Reading checks discourage faking rather than making it impossible: scripted heartbeats and LLM answers remain possible. A direct on-chain settle after the deadline cannot see an off-chain passed check-in, so our API retries pending payouts and refuses to settle while one is pending.
```

## Lead contact

```
Name: [Shay to fill]
Email: [Shay to fill]
Contact handle: [Shay to fill]
```

## Logo

```
[Fan-made artwork of Lofi, created for the CLAY III hackathon.]
```

Personality: Lofi is the trail companion and check-in host, warm and never shaming, waiting at camp on missed days, holding your place in grace and disputes, climbing camp by camp to the summit. Community: classmates climb shared material as a Yeti expedition, own pledges, progress and vouches. Research and bible in docs/PERSONALITY.md. Fan-made artwork of Lofi, created for the CLAY III hackathon.

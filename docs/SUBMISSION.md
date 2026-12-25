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
Kanji lets you pledge test money to finish a book and earn it back by proving, in a short AI discussion, that you actually read each part.
```

## Description

```
Kanji is a reading pledge app for people rebuilding a reading habit. You pick a free public-domain book, set a goal, and pledge an amount that locks on Sui testnet. The pledge splits equally across milestones. You read inside the app while the server times each page, so skimming and rapid flipping do not count. At each milestone you discuss what you read with an AI that scores accuracy, detail and consistency. Pass, and that share returns to you at once through the Move contract. Miss the final deadline, and only the unpassed shares go to charity. Cancel within 24 hours for a full refund if nothing has passed. Finish the book for a non-transferable badge and a shareable completion card.

Books live on Walrus testnet (18 Project Gutenberg titles uploaded and served through the API). Check-in transcripts are Seal-encrypted, stored on Walrus, and only a hash goes on-chain. Sign-in is Google through Enoki zkLogin, and the interface never shows account or fee mechanics. Test money is fake and everything runs on testnet.

Current state, stated plainly: the backend, Move contracts, Walrus library, Seal transcripts and demo cycle are built, deployed and proven with testnet transactions. The product frontend design is being supplied separately and wired to the typed client and API contract in the repo, so this submission shows the working system and demo cycle rather than a finished consumer interface.
```

## Links

```
Live API health: https://kanji-api-tau.vercel.app/api/health
GitHub repo: https://github.com/devshaydez/kanji
Demo video: [add YouTube link, 3 to 5 minutes]
```

## Sui package ID

```
0x43fbffbc4051d3e958a1ff4105504e05523b9cec3a50b11a7a98c4a5989f4abf
```

## Proof links

```
Package publish: https://suiscan.xyz/testnet/tx/FXuqFeYaRbpcEZsN1NpjvRvDqMiSHZ4EFocuPTWWCaQN
Pledge created through the API: https://suiscan.xyz/testnet/tx/6fceEL6t3B1UaNs43h5B5diNJhzBZkVE4HeABy2Ar4qN
Milestone pass paid back: https://suiscan.xyz/testnet/tx/FNZWGLuFjvhpXjM269oFyaxioXfLtxSn2Z6FNT1pjGkK
DeepBook swap: https://suiscan.xyz/testnet/tx/26EYruwF53HTwWzZC1MD7eyTkHkVc3zEHwts7AwjwBj4
```

## What is built

```
Move package on Sui testnet with 18 passing unit tests: pledge, pass, cancel, extend, settle, badge, Seal policy.
API backend live on Vercel with 30 routes and 36 passing tests: library, goals, server-timed reading, AI check-ins, dashboard data, clubs, streak leaderboard, reminders and settle job, delete-my-data.
18 Gutenberg books on Walrus testnet, served with source labels, expiry recorded.
Seal-encrypted transcripts on Walrus, hash only on-chain, wrong signer denied in testing.
Demo mode with minute-scale deadlines that runs the full cycle on testnet.
Typed client SDK and a frontend brief so the design integration is mechanical.
```

## Known limits

```
The DeepBook SUI_DBUSDC test pool has no bids right now, so signed-in pledges are refused with a plain error and no money is taken. Live pledge proof ran in demo test SUI, labelled as such. The contract runs on DBUSDC with no change once liquidity exists.
The charity address is a labelled placeholder until the organisers provide the real Lofi Foundation address.
Google sign-in, Enoki sponsoring and Gemini grading need their free keys set in env. Without them the API says so and check-ins run in labelled practice mode.
Frontend design is pending integration. No finished consumer UI is claimed.
```

## Lead contact

```
Name: [Shay to fill]
Email: [Shay to fill]
Contact handle: [Shay to fill]
```

## Logo

```
[Shay to supply square JPG or PNG. No Lofi character or logo is used.]
```

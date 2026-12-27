# Kanji

Reading pledge app for CLAY III (Lofi x Sui, AI product track). Pledge test money to finish a book, pass an AI discussion per milestone to earn each share back, unpassed shares to charity. Testnet only, everything free, test money is fake.

Layout: Next.js app at the root: Shay's supplied screens (app/ pages, components/, globals.css as given, frontend/ wiring) plus the API (app/api/, lib/, client/ typed SDK). Preserve the supplied UI exactly; additions reuse its tokens. Frontend audit: docs/FRONTEND-AUDIT.md. Move package in move/ (module kanji::pledge), chain spikes and evidence in chain/, book texts on Walrus (books-walrus.json, docs/WALRUS-BOOKS.md). Deployed ids and signatures: chain/CHAIN.md. Public ids default in lib/config.ts, env overrides (ENV.md). Frontend contract: docs/FRONTEND-BRIEF.md plus client/index.ts.

Commands:
- Test: `npm test` and `npm run typecheck`. Move: `cd move && sui move test </dev/null`.
- Build: `npm run build`.
- Demo cycle against a running server: `BASE_URL=http://localhost:3000 npm run demo-cycle`.
- Books to Walrus: `npm run upload-books`.

Rules:
- Only chain scripts rewrite chain/evidence.json. API demo evidence goes in chain/evidence-api.json.
- Never print, log or commit secret values. Keys live outside the repo and load through env.
- Label every on-chain leg honestly: onChain true or false, digest, explorer link. Never fake a swap, a pass or storage. DeepBook liquidity is an operator-seeded margin bid (10 SUI at 0.55 DBUSDC, expires within 3 days, refresh chain/scripts/10-deepbook-margin.ts); the swap builder is quote-first and refuses plainly when the bid lapses. Demo pledges run in demo test SUI.
- Copy: no em dashes in user-facing copy, and follow the copy constraints in docs/FRONTEND-BRIEF.md.
- Charity address is a placeholder until the real Lofi address is set in env and repointed on-chain. Health flags it.

# Environment variables

All free. No card needed for any of these. Names only here, values go in the deployment settings, never in code or chat.

Public testnet chain ids are baked in as defaults in `lib/config.ts` (package, config, verifier cap, DBUSDC type, SUI_DBUSDC pool, DeepBook package), so health shows the chain configured out of the box. The env lines for them are overrides. The charity default is the real Lofi Foundation address 0xb1a99b2135e594ed62506352a79362a146dda11398cacb187cb42533b66ce69c, and the on-chain Config charity is repointed to it with the AdminCap (`set_charity`, tx in chain/evidence.json). Testnet funds are fake; no real value reaches the foundation in this demo. Full deployed state is in `chain/CHAIN.md`.

| Variable | Required | Where Shay creates it free | What breaks without it |
|---|---|---|---|
| NEXT_PUBLIC_ENOKI_PUBLIC_KEY | For Google sign-in | Enoki portal (portal.enoki.mystenlabs.com), create app, public key | Google sign-in off, demo still works |
| NEXT_PUBLIC_GOOGLE_CLIENT_ID | For Google sign-in | Google Cloud console, OAuth client ID (web), free | Google sign-in off |
| ENOKI_PRIVATE_KEY | For sponsored transactions | Enoki portal, same app, private key | /api/tx/sponsor and execute return 503 |
| GEMINI_API_KEY | For real Lofi check-ins | Google AI Studio, free API key | Labelled offline practice questions, Lofi not grading; practice releases no share and marks nothing passed outside demo mode |
| GEMINI_MODEL | Optional | Defaults to gemini-3.5-flash-lite in code | Nothing |
| DATABASE_URL | For persistence | Supabase or Neon free Postgres, connection string. Run db/schema.sql once | In-memory store, labelled in API, data resets on restart |
| SESSION_SECRET | Production | Any long random string Shay generates | Dev fallback secret, flagged in /api/health |
| CRON_SECRET | Production | Any long random string | Cron route fails closed with 503. Daily Vercel cron in vercel.json sends it as a Bearer header automatically when set in Vercel |
| TELEGRAM_BOT_TOKEN | For Telegram reminders | @BotFather in Telegram: /newbot, copy token into Vercel env only, never chat or repo | Connect Telegram stays off, no reminders sent |
| TELEGRAM_BOT_USERNAME | For Telegram reminders | Bot username chosen in BotFather, without @ | Connect link cannot be built |
| TELEGRAM_WEBHOOK_SECRET | For Telegram reminders | Any long random string; set webhook once with setWebhook secret_token to this value, url https://kanji-yeti.vercel.app/api/telegram/webhook | Webhook refuses updates, /start and /stop do nothing |
| NEXT_PUBLIC_APP_URL | Optional | Defaults to https://kanji-yeti.vercel.app | Reminder links use default live address |
| NEXT_PUBLIC_VAPID_PUBLIC_KEY | For web push | Generated VAPID key pair, public half | Push subscribe cannot start |
| VAPID_PRIVATE_KEY | For web push | Generated VAPID key pair, private half, Vercel env only never repo or chat | Push sends fail, reminders not marked sent |
| VAPID_SUBJECT | Optional | Defaults to the live app URL | Nothing |
| NEXT_PUBLIC_PLEDGE_COIN_TYPE | Ignored | Legacy switch, no longer read | Signed-in pledges always swap SUI to DBUSDC on DeepBook, auto-sized from the live quote, DEEP fee bought in-transaction when needed; demo pledges run in demo test SUI. If the quote cannot fill, goal creation returns a plain error and takes no money |
| DEMO_PLEDGE_MIST | Optional | Demo pledge size in mist of test SUI, defaults to 3000000 | Nothing |
| NEXT_PUBLIC_KANJI_PACKAGE_ID | Override | Published Move package id, testnet | Baked-in default package is used |
| NEXT_PUBLIC_KANJI_CONFIG_ID | Override | Shared config object id | Baked-in default config is used |
| NEXT_PUBLIC_DBUSDC_TYPE | Override | DeepBook testnet DBUSDC coin type | Baked-in default type is used |
| NEXT_PUBLIC_LOFI_CHARITY_ADDRESS | Optional override | Lofi Foundation charity address | Defaults to the real foundation address 0xb1a99b2135e594ed62506352a79362a146dda11398cacb187cb42533b66ce69c |
| DEEPBOOK_PACKAGE_ID | Override | DeepBook testnet package id, for sponsor allowlist | Baked-in default is used |
| DEEPBOOK_POOL_ID | Override | SUI_DBUSDC pool object id | Baked-in default pool is used |
| VERIFIER_SECRET_KEY | For record_pass | Server account key (suiprivkey), funded from testnet faucet, holding the VerifierCap and ReviewerCap | Passes recorded locally only, disputes cannot resolve on-chain, share not released on-chain |
| VERIFIER_CAP_ID | Override | VerifierCap object id | Baked-in default cap is used |
| REVIEWER_CAP_ID | Override | ReviewerCap object id (dispute resolve) | Baked-in default cap is used |
| REVIEWER_SECRET | For dispute review | Any long random string, operator only | Dispute resolve route fails closed with 503; disputes stay open and settlement stays held |
| KANJI_ZKLOGIN_HARNESS | Dev only | Set to 1 only while proving live Google sign-in at /dev/zklogin | Harness route 404s (the production default) |
| DEMO_ACCOUNT_SECRET_KEY | For on-chain demo | Server demo account key (suiprivkey), funded from faucet | Demo runs locally, labelled not on-chain |
| SEAL_KEY_SERVER_IDS | Override | Seal testnet key server object ids, comma separated | Default testnet servers from chain/scripts/06-seal.ts are used, threshold 2 |
| BOOKS_WALRUS_JSON | Optional | Output of npm run upload-books | books-walrus.json beside the app is read instead; without either, books served from Gutenberg, labelled |
| WALRUS_PUBLISHER_URL | Optional | Defaults to Walrus testnet publisher | Nothing |
| WALRUS_AGGREGATOR_URL | Optional | Defaults to Walrus testnet aggregator | Nothing |
| SUI_GRPC_URL | Optional | Defaults to Sui testnet fullnode gRPC | Nothing |

Demo deployment recipe: `DEMO_ACCOUNT_SECRET_KEY` set to the demo reader key, `VERIFIER_SECRET_KEY` set to the verifier key holding the VerifierCap, plus `SESSION_SECRET` and `CRON_SECRET`. Demo pledges then run on testnet in small amounts of demo test SUI, placed directly with no swap, and every leg is labelled with onChain true or false, digest and explorer link.

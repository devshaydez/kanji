<p align="center"><img src="docs/banner.jpg" alt="Kanji: Bet on yourself. Rebuild your reading habit with the Yeti." width="100%"></p>

**Kanji is a reading app where you pledge money on finishing a book and earn it back camp by camp, with Lofi the Yeti as your companion.** Sign in with Google, lock your pledge, read, and chat with Lofi about what you read.

<p align="center"><a href="https://kanji-yeti.vercel.app/?judge"><b>Judge preview: under 2 minutes</b></a> · <a href="https://kanji-yeti.vercel.app"><b>▶ Live app</b></a> · <a href="https://youtu.be/ZrGjzvPt5KA"><b>Demo video</b></a></p>

## Why it's different

- **You have something on the line.** Pass a camp and that share comes back. Whatever stays unpassed after the deadline and a 48-hour grace period goes to the Lofi Foundation.
- **Lofi checks in like a companion.** A short chat by voice or text about what you just read, with a hint if you're stuck.
- **Your progress is a climb.** Lofi walks the mountain with you, from base camp to the summit.
- **Grows through study groups.** Start with one book on your own, or
  upload your material and pledge to finish it with classmates, each with
  their own pledge.
- **Lofi reminds you.** Miss a reading day and get a nudge as a phone or browser notification, on Telegram, or both.
- **No shame when you slip.** Ask Lofi for help with your pace, your focus or your next book.

## How it works

```mermaid
flowchart LR
  A[Sign in with Google] --> B[Pick a book or upload yours] --> C[Pledge] --> D[Read] --> E[Chat with Lofi]
  E -->|pass| F[Share comes back and you climb]
  E -->|not yet| D
  C -.->|unpassed after deadline and grace| G[Lofi Foundation]
```

<p align="center"><img src="docs/screens.png" alt="Kanji: landing page, mountain climb, reader, check-in with Lofi, camp reached and Ask Lofi"></p>

## Try it (5-minute tour)

1. Open the [live app](https://kanji-yeti.vercel.app) and **sign in with Google**. No wallet to install.
2. Claim test funds.
3. Pick **The Yellow Wallpaper**, choose 2 camps and lock your pledge.
4. Read the 7 pages to Camp 1.
5. Chat with Lofi and get that share back.

**Want reminders?** In Settings, turn on Reminders or connect Telegram, and pick your reading days. On iPhone, add Kanji to your Home Screen first to get notifications.

Just looking? The free books can be read before you sign in. Pledging, check-ins and progress need an account.

*Testnet only. All money is fake.*

## Powered by Sui

| | What it means for the reader |
|---|---|
| **zkLogin (Enoki)** | Google sign-in, no wallet to install |
| **Move** | The contract holds your pledge and decides where it can go |
| **DeepBook** | Your pledge is swapped into test dollars |
| **Walrus** | Books and uploads are stored on decentralized storage |
| **Seal** | Your uploads and journal stay private |

Proof on-chain: [package](https://suiscan.xyz/testnet/object/0xb90358068c7ba95623d20a1d8e22e5ce9a6c37b702863bcdddd49ddb7878a595) · [milestone paid out](https://suiscan.xyz/testnet/tx/8Wrvf6xQfFPDZPsPn4jQbUVC2iQTr5tG76CtTbd4MPtU) · [DeepBook swap](https://suiscan.xyz/testnet/tx/FRVdE2E9CS1p12x3ghCgggyR134hMFr85cyMxmVDweSE) · [group upload passed](https://suiscan.xyz/testnet/tx/2Q73eb7FgwgnLMgGhoRDXrXSWp2rm1a41JjtRvbtwctG)

## Honest limits

Check-ins make faking harder, not impossible. One operator key each records passes and resolves disputes. DeepBook test liquidity is seeded by us.

## For developers

`npm ci && npm test && npm start`, contract tests with `cd move && sui move test`. See [setup](ENV.md), [architecture](docs/ARCHITECTURE.md) and [full evidence](docs/EVIDENCE.md).

Built for CLAY III (Lofi x Sui), AI Product track. Fan-made artwork of Lofi, created for this hackathon.

# Kanji chain spikes (Sui testnet, 2026-12-25)

All hashes/IDs below are real testnet results, also in `evidence.json`.
Explorer format verified live (HTTP 200): `https://suiscan.xyz/testnet/tx/<digest>`.
Client: `SuiGrpcClient` from `@mysten/sui/grpc`,
`baseUrl: https://fullnode.testnet.sui.io:443` (no JSON-RPC anywhere).
Toolchain: `sui 1.86.1-a303423c9359` (official MystenLabs
`testnet-v1.86.1` ubuntu-x86_64 release), Node v24,
`@mysten/sui` 3.2.0, `@mysten/deepbook-v3` 3.5.0, `@mysten/walrus` 2.0.6,
`@mysten/seal` 2.0.6, `@mysten/enoki` 2.0.6 (pinned in `package.json`).

Environment quirks worth knowing: `sui move test` hangs waiting on stdin
unless run with `</dev/null`; `sui client` native gRPC cannot traverse
this sandbox proxy (`InvalidContentType`), and
`sui move build --dump-bytecode-as-base64` aborts here, so publish was
done via TS SDK `tx.publish` of `move/build/.../pledge.mv` bytecode
(clean `sui move build` first — test-build bytecode fails verification).

## 1. Keypairs + faucet (`scripts/01-faucet.ts`)

Secrets live outside this directory in `../.secrets/keys.json` (chmod 600).
Charity is a generated **placeholder, not the Lofi Foundation address**;
point `Config` at the real address with `set_charity` before any real use.

| Role | Address | Faucet result |
|---|---|---|
| deployer | `0xf85723c689743bfa3905073c56d5bd8ff2d918ec3f0d3a201f8e7a3894f0a45f` | 2 SUI: `Edad5LbxQj7VC2TpSnxu7FpvJ9xKsTaWxDefTexs6u6p`, one PoW timeout (no digest), `5YoKf5pdeAx5WoZSCTedQmJEhuDX41NYbaGhwkqAhGzc` |
| reader | `0x73f2677da0db9e33b0cb78f0001be5bd992960559fccac5f520d119ebb2f162e` | 1 SUI: `6kA5hu4gwHVaxBgGXDpfZhCAf1SCbUjCuMCrxV4CHPvM` |
| verifier | `0x2abbac7e8be68232d553a971522c23b0444c6a1448f3c5d5dc988cbf81f9ea5f` | 1 SUI: `2R2PrsLZwsCjXUgxQhq2GfS3MzSY8q84jWcEwjFBAcmL` |
| charity placeholder | `0xdfb880272cdc0f37d6a718a83fb9a214601353f854aa62377048aaf8329b0cf5` | not funded by faucet |

`requestSuiFromFaucetV3` (PoW, difficulty 9000, 1 SUI per payout) works;
one attempt timed out client-side with no digest and was retried.

## 2. DeepBookV3 (`scripts/02-deepbook.ts`) — read this before building the pledge flow

**SUI -> DBUSDC cannot fill on testnet right now.** The `SUI_DBUSDC` pool
(`0x1c19362ca52b8ffd7a33cee805a67d40f31e6ba303753fd3a4cfdfacea7163a5`)
has asks but **zero bids**:

- `poolBookParams`: tickSize 0.00001, lotSize 0.1, **minSize 1 SUI**
  (so a 0.5 SUI pledge swap is below minimum size anyway).
- `getQuantityOut('SUI_DBUSDC', 0.5, 0)` = `{baseOut: 0.5, quoteOut: 0, deepRequired: 0}`;
  same `quoteOut: 0` at 1/2/5/10/50/100 SUI. Input-fee variant also 0.
- Level-2: bids `[]`, asks `[2, 2.01, 2.04, 3, 3.76, ...]` DBUSDC per SUI.
  Vault holds 4265.27 SUI / 2659.03 DBUSDC / 367.72 DEEP, but that is
  maker inventory, not bid liquidity. Not whitelisted; takerFee 0.001.
- Reverse direction works in quotes: 5 DBUSDC in -> 2.4 SUI out,
  `deepRequired: 0.148111` DEEP (that is the DEEP fee scale for this pool).
- Real attempted swap, 1 SUI, `minOut: 1.5` DBUSDC, `deepAmount: 1`:
  failed in transaction resolution with
  `MoveAbort ... abort code: 12, in '0x4b1c2a82...::pool::swap_exact_quantity'`
  (no digest, no gas spent). Exact error in `evidence.json`.
- `DEEP_DBUSDC` book is completely empty. `WAL_DBUSDC` has one bid
  (10 WAL @ 0.01) but Walrus-exchange WAL type
  (`0x8270feb7...::wal::WAL`, verified by simulating `exchange_all_for_wal`)
  differs from the DeepBook pool WAL type (`0x9ef7676a...::wal::WAL`),
  so that route cannot fill either.

What did work, for real: **0.5 SUI -> 18 DEEP** on the whitelisted
`DEEP_SUI` pool (`0x48c95963e9eac37a316b7ae04a0deb761bcdcc2b67912374d6036e7f0e9bae9f`),
`deepAmount: 0`, minOut 17 DEEP, quote `{baseOut: 18, quoteOut: 0.02264, deepRequired: 0}`.
Digest: `26EYruwF53HTwWzZC1MD7eyTkHkVc3zEHwts7AwjwBj4`.
So DEEP for fees is obtainable gaslessly-fee-free via `DEEP_SUI`;
DBUSDC is not obtainable by swapping today. Per DeepBook docs the
reliable testnet DBUSDC source is their token-request form (not submitted
here), or the operator seeds bid liquidity on `SUI_DBUSDC` (needs DBUSDC
first). Product implications for the web half:

- Always quote first; treat `quoteOut == 0` as a first-class state
  ("demo money unavailable right now"), never submit a doomed swap.
- Pledge swaps must be >= 1 SUI (minSize) and lotSize 0.1.
- SDK amounts are **human units** (0.5 = 0.5 SUI); SDK scales internally.
- `swapExactBaseForQuote` returns `[baseOut, quoteOut, deepOut]` coins;
  transfer or consume all three in the PTB.
- DBUSDC type: `0xf7152c05930480cd740d7311b5b8b45c6f488e3a53a11c3f74a6fac36a52e0d7::DBUSDC::DBUSDC` (6 dp).
  DEEP type: `0x36dbef866a1d62bf7328989a10fb2f07d769f4ee587c0de4a0a256e57e0a58a8::deep::DEEP` (6 dp).

Because no DBUSDC could be obtained, live pledge scenarios ran with
`T = 0x2::sui::SUI` and are labelled as such everywhere. The Move package
is generic over `T`; switching to DBUSDC needs no contract change.

## 3. Walrus (`scripts/03-walrus.ts`)

Publisher HTTP `PUT https://publisher.walrus-testnet.walrus.space/v1/blobs?epochs=53`
with a 476-byte public-domain excerpt (Pride and Prejudice ch. 1):

- blobId: `eVT5eovP5nFYjVO67X0FIt7t40ddECFE2iVD_aU7_r8`
- blob object: `0xaf32a9cb5d23d3f39ac75774c24aecb768e77afd2364f6c1e61cde916497a1b1`
- registeredEpoch 620, **endEpoch 673** (53 epochs), cost 18146205 (publisher-paid)
- Aggregator readback `GET https://aggregator.walrus-testnet.walrus.space/v1/blobs/<blobId>`:
  476 bytes, sha256 `08bad412faeb829a2eba4fc6e18d943b402e98ec7560582d79be48ede8abe40f`,
  identical to upload. Verified byte-for-byte.

## 4. Seal (`scripts/06-seal.ts`, after deploy + scenarios)

`@mysten/seal` 2.0.6 has no `getAllowlistedKeyServers`; servers are
explicit `serverConfigs`. Used threshold **2** across Mysten testnet
committee (`0xb012378c...`, aggregator `https://seal-aggregator-testnet.mystenlabs.com`)
plus two independent Open servers (`0x73d05d62...`, `0xf5d14a81...`).

- Identity: pledge object ID raw bytes, hex without `0x`
  (spike pledge `0x730e3e7e5816ec830fcffb94506eec49a6faf30af794b107b4fd6d102c55d880`).
- Encrypt: 489-byte encrypted object. Reader `SessionKey` (signed by
  reader keypair) decrypt: **plaintext matches**. Verifier: **matches**.
- Wrong signer (deployer, neither reader nor `Config.verifier`), fresh
  `SealClient`: **fails** with `User does not have access to one or more
  of the requested keys`. Note: reusing one `SealClient` caches derived
  keys and lets a wrong signer decrypt from cache — use a fresh client
  (or accept cache semantics deliberately) in the web half.
- Default Seal timeout was too short once (TimeoutError); `timeout: 90_000` fixed it.
- **No transaction hash exists for decrypt** — key servers dry-run the
  `seal_approve_transcript` PTB off-chain and return key shares.

## 5. Enoki (docs only — no keys available, no call faked)

Exact flow for the web half, from `@mysten/enoki` 2.0.6 types + Enoki docs:

1. Browser: `registerEnokiWallets({ apiKey: NEXT_PUBLIC_ENOKI_PUBLIC_KEY,
   providers: { google: { clientId: NEXT_PUBLIC_GOOGLE_CLIENT_ID } }, client })`
   gives a zkLogin wallet; user signs in with Google, no seed phrase.
2. Browser builds the PTB (swap + `create_pledge`, see CHAIN.md) and
   serializes **kind bytes only**:
   `const kindBytes = await tx.build({ client, onlyTransactionKind: true })`.
3. Server (private key, never in browser):
   `new EnokiClient({ apiKey: ENOKI_PRIVATE_KEY }).createSponsoredTransaction({
     network: 'testnet', transactionKindBytes: toBase64(kindBytes),
     sender: userAddress,
     allowedMoveCallTargets: [
       '<deepbookPkg>::pool::swap_exact_base_for_quote',
       '<kanjiPkg>::pledge::create_pledge', ...],
     allowedAddresses: [userAddress] })`
   returns `{ bytes, digest }`. Allowlist options must be enabled on the
   API key in the Enoki Portal (on by default).
4. Browser signs `bytes` with the Enoki/zkLogin wallet; server calls
   `executeSponsoredTransaction({ digest, signature })`. Enoki pays gas.
5. **Pledge coin must not be split from the gas coin**: under sponsorship
   the gas coin is Enoki's, so `tx.gas` / `coinWithBalance` SUI sourcing
   that falls back to gas will fail or spend sponsor funds. Pass an
   explicit user-owned SUI coin object as DeepBook `baseCoin`, and pass
   the swap's `quoteOut` coin result directly into `create_pledge`.
   Likewise `record_pass`/`settle` payouts go to reader/charity from the
   pledge balance, never from gas.

Env vars needed: `NEXT_PUBLIC_ENOKI_PUBLIC_KEY`,
`NEXT_PUBLIC_GOOGLE_CLIENT_ID` (browser), `ENOKI_PRIVATE_KEY` (server
only). Portal setup: testnet enabled, Google provider with the OAuth
client ID + redirect URLs, sponsored transactions enabled on the private
key, gas budget caps set. None of this was executed here — no keys exist yet.

## Update 25 Dec 2026: margin-seeded bid fills the swap

The spot book still had zero bids and the token-request form is closed,
but DeepBook Margin works: borrowed 5.51 DBUSDC against 4 faucet SUI
collateral (margin manager
`0x904750338b17ef84e835628713163b07b8ff7f7ca56a27c0edde6bd7e3388c49`),
placed bid 10 SUI at 0.55 DBUSDC, payWithDeep false:
https://suiscan.xyz/testnet/tx/44w1ChB9QzG3JwPaAJWzJsgg1tgVpcPvraeSt2ChsUgm
Quote went 0 to 0.55 DBUSDC per SUI. Real swap 1 SUI to DBUSDC:
https://suiscan.xyz/testnet/tx/6gP8vFuosATqeQuE3HpqMHqGHbLW8XLyYQLPVitGFTo3
0.5 DBUSDC pledge from swapped funds:
https://suiscan.xyz/testnet/tx/EAsPt6SKwnjPYCAXV7sL5j7ryiec7eR9WU37P2ojAhAR
Operator-seeded testnet liquidity, not organic. Margin orders expire
within 3 days; refresh with chain/scripts/10-deepbook-margin.ts.
Unwind: cancel bid, repay_quote, withdraw collateral.

## Update 27 Dec 2026: bid refreshed before expiry

The 25 Dec bid was still live (quote 0.55 DBUSDC per SUI, 9 SUI left)
but would expire within 3 days of 25 Dec, before the 30 Dec submission
aim. Placed a fresh 10 SUI bid at 0.55 DBUSDC against another 5.51
DBUSDC margin borrow (4 faucet SUI collateral, margin manager
`0x86fd88a5dfaacd4aaef0e4aebd7f6b750b689f2d9c535c0d2b2b6f951e827fd0`):
https://suiscan.xyz/testnet/tx/6CJst9jhdswe2EDC8SmF2e3sxb4fRdHQxZohXkwxB5Tb
Quote after: 1 SUI to 0.55 DBUSDC, 18 SUI total depth across both bids.
Real swap 1 SUI to DBUSDC:
https://suiscan.xyz/testnet/tx/CnHmqEX6VeDp6prsxpedfSY7ncTgxVXAm7L9aogmEV6P
0.5 DBUSDC pledge from swapped funds:
https://suiscan.xyz/testnet/tx/DGmJpswJ7DWrBPXYZaVogGg2cGkEvJFrfyRzV5parApq
Refresh again by 30 Dec 2026. While a bid is live the script skips the
margin leg, so refresh early with FORCE_BID_REFRESH=1; the previous bid
stays in evidence as previousBid.

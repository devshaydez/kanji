# Kanji chain half — deployed state (Sui testnet)

## Package v3 (current): group uploads material access

- Package: `0xb90358068c7ba95623d20a1d8e22e5ce9a6c37b702863bcdddd49ddb7878a595`
  publish digest `69g3BNjTzqfAusngjxRHZ6NarvMwTjMnRjtTtti2ra2E`
  (https://suiscan.xyz/testnet/tx/69g3BNjTzqfAusngjxRHZ6NarvMwTjMnRjtTtti2ra2E)
- Config (shared): `0x102bfceab3bded87b96d4de27f83de46ef5ad16477dbcfaa62d8b37c030d05ce`
- VerifierCap (verifier): `0x76af2e2a8a456a0cfda17a6d00a49286fdd193598c40f230c0bde0b254d77c75`
- ReviewerCap (verifier): `0xbd6ead2b6a366612230b045986fd732b5fa851a58fed28e9495bf603b87fa23d`
- AdminCap (deployer): `0x2eb17101d0f7ceb9d28f442e569a7b7699ae23898db06a43b369c54acdd8ba45`
- Setup tx: `{'label': 'set_charity(placeholder)+set_verifier+transfer VerifierCap and ReviewerCap to verifier (server operator)', 'digest': '9m3ZjoWknWkn2gMPWUEvm4r1VezxzGXuXKWRuQBG5pUA', 'explorer': 'https://suiscan.xyz/testnet/tx/9m3ZjoWknWkn2gMPWUEvm4r1VezxzGXuXKWRuQBG5pUA'}`
- Charity: real Lofi Foundation address `0xb1a99b2135e594ed62506352a79362a146dda11398cacb187cb42533b66ce69c`, repointed in Config by set_charity tx `5F7EASLuRvjhFVGJ4CTjFopRCRgA5Hg4uk8UTJtnWUnR` (https://suiscan.xyz/testnet/tx/5F7EASLuRvjhFVGJ4CTjFopRCRgA5Hg4uk8UTJtnWUnR), verified by reading Config back. Settle routes unpassed shares to Config.charity, so this is the settle destination. Testnet funds are fake; no real value reaches the foundation in this demo.
- Modules: kanji::pledge (unchanged rules from v2) plus kanji::material.
  MaterialAccess is a shared object with owner, members (cap 64),
  removed flag, report count and content hash. seal_approve_material
  approves owner, member or config verifier only when not removed;
  a report alone never blocks reading. Operator variants
  (add/remove member, remove, restore) require owner or config
  verifier and run only after API session and permission checks.
  Restore is operator-only so an owner cannot undo a reviewer removal.
- Seal identity for material: MaterialAccess object id raw bytes hex
  without 0x. Live scenarios: chain/evidence.json
  materialScenariosV3 (owner/member decrypt, non-member and removed
  member denied, removed material denied for owner, restore, pledge
  create and record_pass rerun on v3).
- Move unit tests: **43 passed** (27 pledge, 16 material).
- The v2 deployment below is superseded (tag kanji-v2-76207e0); its
  pledges remain readable.

## Package v2 (superseded): grace, dispute hold, journal Seal

- Package: `0xfc12983495a40ef4b565f607b8f9a030e7d136b4540b13a28789705e36f1e933`
  publish digest `AtKnj1cdbd45ZvMGD3S4AyHkknXQGR1MzCjby5Z66dhU`
  (https://suiscan.xyz/testnet/tx/AtKnj1cdbd45ZvMGD3S4AyHkknXQGR1MzCjby5Z66dhU)
- Config (shared): `0x1012dfb427b14638fd89a5af4072d72d49ff554a4976eeee253a93171938f2ef`
- VerifierCap (verifier): `0xae11e99e2b1e3f9c219d4d129966783666b5602ae73249b119054c3de5a279a8`
- ReviewerCap (verifier, server operator on testnet): `0xb9e2cfa6596eeb275550b3bf3b80331b060c71be8744e3fbe06a8e1ae1c015e0`
- AdminCap (deployer): `0x5a108f3bb0c87561df57a209fb28c46449320df5c81db567266ce39d6c192375`
- Setup tx: `BXMCQuC6kLvimWDaK1GUF1etTfeF1wXKoMuvEDwUJEYW`
- Grace: `GRACE_MS = 172800000` (48h). `settle` aborts inside grace and
  while any dispute is open. `open_dispute` is reader-only until grace
  ends. `resolve_dispute` needs ReviewerCap; uphold pays the share and
  marks passed, reject clears the hold. `record_pass` may land during
  grace and while a dispute on that milestone is open.
- Journal Seal identity: reader address raw bytes hex without `0x`;
  `seal_approve_journal(id, config, reader)` approves reader or verifier.
- Live scenarios: chain/evidence.json `scenariosV2` (dispute in grace,
  settle held abort, uphold pays, pass in grace, badge, reject, extend,
  cancel) and `journalSeal` (Walrus round trip, wrong signer denied).
  Settle after the full 48h is proven by Move clock tests.
- Move unit tests: **27 passed**.
- The v1 deployment below is superseded; its pledges remain readable.


Package `kanji`, module `kanji::pledge` (`move/sources/pledge.move`).
Generic over coin type `T`; intended `T` is DBUSDC, live evidence ran
with `T = 0x2::sui::SUI` because testnet DBUSDC could not be obtained by
swapping (see SPIKES.md §2). No contract change is needed to switch.

## IDs

- Package: `0x43fbffbc4051d3e958a1ff4105504e05523b9cec3a50b11a7a98c4a5989f4abf`
  publish digest `FXuqFeYaRbpcEZsN1NpjvRvDqMiSHZ4EFocuPTWWCaQN`
  (https://suiscan.xyz/testnet/tx/FXuqFeYaRbpcEZsN1NpjvRvDqMiSHZ4EFocuPTWWCaQN)
- Config (shared): `0xdeace207b05da8395ba483a5807211b0131c81b79e4408fd43593150d62376ee`
- VerifierCap (now held by verifier): `0xee0aecf6b3a7730dbf1d53cc3366b39b58e12c4077b8238ba419d75d68b1d53a`
- AdminCap (deployer): `0x843afe2c1da05374f20595d4d6df0c0dbb32b9cd5c49c080cefa0dcf601a6778`
- UpgradeCap (deployer): `0xa843b7d816a565933196138f5fc17fd6c8461e4a11b1b9ed49ab606fb788ac02`
- Setup tx (set_charity placeholder + set_verifier + transfer VerifierCap):
  `AYFjVfaNuAdzAnobwtsYPcFSG4ZnMNDJcQF1fQo73HSZ`

Addresses: deployer `0xf85723c689743bfa3905073c56d5bd8ff2d918ec3f0d3a201f8e7a3894f0a45f`,
verifier `0x2abbac7e8be68232d553a971522c23b0444c6a1448f3c5d5dc988cbf81f9ea5f`,
reader `0x73f2677da0db9e33b0cb78f0001be5bd992960559fccac5f520d119ebb2f162e`,
charity **placeholder** `0xdfb880272cdc0f37d6a718a83fb9a214601353f854aa62377048aaf8329b0cf5`
(NOT Lofi's address; `set_charity` with AdminCap before real use).
Clock object: `0x6`.

Coins/pools: DBUSDC `0xf7152c05930480cd740d7311b5b8b45c6f488e3a53a11c3f74a6fac36a52e0d7::DBUSDC::DBUSDC`,
DEEP `0x36dbef866a1d62bf7328989a10fb2f07d769f4ee587c0de4a0a256e57e0a58a8::deep::DEEP`,
SUI_DBUSDC pool `0x1c19362ca52b8ffd7a33cee805a67d40f31e6ba303753fd3a4cfdfacea7163a5`,
DEEP_SUI pool `0x48c95963e9eac37a316b7ae04a0deb761bcdcc2b67912374d6036e7f0e9bae9f`.

## Function signatures (exact)

```move
public fun create_pledge<T>(config: &Config, coin: Coin<T>, book_id: String,
    milestone_count: u64, final_deadline_ms: u64, clock: &Clock, ctx: &mut TxContext)
public fun record_pass<T>(cap: &VerifierCap, pledge: &mut Pledge<T>,
    milestone_index: u64, transcript_hash: vector<u8>, clock: &Clock, ctx: &mut TxContext)
public fun cancel<T>(pledge: &mut Pledge<T>, clock: &Clock, ctx: &mut TxContext)
public fun extend_deadline<T>(cap: &VerifierCap, pledge: &mut Pledge<T>,
    new_deadline_ms: u64, ctx: &mut TxContext)
public fun settle<T>(config: &Config, pledge: &mut Pledge<T>, clock: &Clock, ctx: &mut TxContext)
public fun open_dispute<T>(pledge: &mut Pledge<T>, milestone_index: u64, clock: &Clock, ctx: &mut TxContext)
public fun resolve_dispute<T>(cap: &ReviewerCap, pledge: &mut Pledge<T>, milestone_index: u64, upheld: bool, ctx: &mut TxContext)
public fun mint_badge<T>(pledge: &mut Pledge<T>, ctx: &mut TxContext)
entry fun seal_approve_transcript<T>(id: vector<u8>, config: &Config,
    pledge: &Pledge<T>, ctx: &TxContext)
entry fun seal_approve_journal(id: vector<u8>, config: &Config, reader: address, ctx: &TxContext)
public fun set_charity(cap: &AdminCap, config: &mut Config, new_charity: address, ctx: &mut TxContext)
public fun set_verifier(cap: &AdminCap, config: &mut Config, new_verifier: address, ctx: &mut TxContext)
public fun set_paused(cap: &AdminCap, config: &mut Config, paused: bool, ctx: &mut TxContext)
```

Rules enforced on-chain: equal split with remainder to last milestone;
pass pays reader immediately, once per milestone, not after final
deadline; cancel reader-only within 24h and only if nothing passed;
extend later-only (VerifierCap); settle anyone, only after final
deadline, remainder (= unpassed shares) to `Config.charity`, aborts
`ENoRemainder` if fully passed; badge reader-only, all passed, once,
`key`-only (no `store`, cannot be transferred by PTB); paused blocks
create. Events: `PledgeCreated`, `MilestonePassed`, `PledgeCancelled`,
`DeadlineExtended`, `PledgeSettled`, `BadgeMinted`, `CharitySet`,
`VerifierSet`, `PausedSet`. Status: 0 active, 1 settled, 2 cancelled.
Read helpers: `config_charity/verifier/paused`,
`pledge_reader/status/balance_value/total_amount/milestone_amounts/passed/final_deadline_ms/badge_minted`.

Unit tests: **18 passed, 0 failed** (`sui move test </dev/null`):
equal split+remainder, pass pays, double pass, cancel/mint by non-reader,
mint before all passed, early settle, settle pays charity only unpassed,
settle fully-passed abort, cancel in window / after pass / after 24h,
extend earlier abort + later ok, paused create, badge once + second mint,
pass after cancel.

## Seal identity format (exact, for web half)

Seal `id` = pledge object ID raw 32 bytes as hex **without** `0x`
(`pledgeId.slice(2)`); `packageId` = package above; Seal prefixes the
package ID internally. `seal_approve_transcript` receives that 32-byte
`id`, asserts it equals the pledge's object ID bytes, and approves only
if sender is the pledge reader or `Config.verifier`. Decrypt PTB:
`moveCall seal_approve_transcript<T>(pure.vector('u8', fromHex(id)), config, pledge)`,
build with `onlyTransactionKind: true`, pass bytes + `SessionKey` to
`sealClient.decrypt`. Fresh `SealClient` per user (key cache warning in
SPIKES.md §4). Threshold 2, server configs in `scripts/06-seal.ts`.

## How the web half builds the pledge PTB (swap + create in one PTB)

```ts
const tx = new Transaction();
// Quote first (db.getQuantityOut); abort UX if quoteOut === 0.
// Explicit user-owned SUI coin as baseCoin — never split pledge funds
// from tx.gas (Enoki sponsor owns the gas coin).
const [baseOut, quoteOut, deepOut] = tx.add(db.deepBook.swapExactBaseForQuote({
  poolKey: 'SUI_DBUSDC', amount: suiAmount /* >= 1, human units */,
  deepAmount, minOut, baseCoin: tx.object(userSuiCoinId),
  deepCoin: tx.object(userDeepCoinId), // or omit if deepAmount 0 valid
}));
tx.moveCall({
  target: `${KANJI_PACKAGE}::pledge::create_pledge`,
  typeArguments: [DBUSDC_TYPE],
  arguments: [tx.object(CONFIG_ID), quoteOut, tx.pure.string(bookId),
    tx.pure.u64(milestoneCount), tx.pure.u64(finalDeadlineMs), tx.object('0x6')],
});
tx.transferObjects([baseOut, deepOut], userAddress);
```
Then Enoki-sponsor the kind bytes (SPIKES.md §5) with
`allowedMoveCallTargets` covering the DeepBook swap target and
`create_pledge`. Server-side `record_pass`/`extend_deadline` are signed
by the verifier key holding VerifierCap; `settle` can be signed by
anyone (cron/keeper); `cancel`/`mint_badge` by the reader.

## Live evidence (all testnet, T = SUI, pledge amount 3,000,000 mist each)

| Step | Digest |
|---|---|
| DeepBook swap 0.5 SUI -> 18 DEEP | `26EYruwF53HTwWzZC1MD7eyTkHkVc3zEHwts7AwjwBj4` |
| Publish package | `FXuqFeYaRbpcEZsN1NpjvRvDqMiSHZ4EFocuPTWWCaQN` |
| set_charity + set_verifier + VerifierCap transfer | `AYFjVfaNuAdzAnobwtsYPcFSG4ZnMNDJcQF1fQo73HSZ` |
| S1 create pledge `0xb21e57ef...fa8832` (3 milestones) | `A4Qw4qp6DVpr72HuvtSka93ex1kyC77VGF1MuzdvdwUv` |
| S1 record_pass 0 | `5Akxc8smZq8KpsYKgURvFSBvk4zbZz634MFtSGaHGuXK` |
| S1 extend_deadline | `DXzigCkdX9tgxG3RDrTvcwKcBnJZL3mqz2hh2VCkacgt` |
| S2 create pledge `0x42bd4eaf...bcb5562` | `2PUvtUatKxSsopCUtCyG6wQuYFuPtiMa4WNsdfBgk7Rc` |
| S2 cancel (full refund) | `Ad7fAmGHK3YNGrXG32wyHADAHHCeVHAQ2t8yd5iQGUBA` |
| S3 create pledge `0x730e3e7e...55d880` | `CL9WjSg7CKAWa4bi2PEr1K9HbZhxdKdQz5aFbphp9fJ7` |
| S3 record_pass 0 / 1 | `9rb7ih5qDaugNiuAbJV72ECEKFNRBVVWzddJp2idsECq` / `By6RTerGQxZEPi792Y18qFfFxfLzK78cmWbKfsLkMUhr` |
| S3 mint_badge `0xdd05fa17...2d745e8` | `873J8McnirFaQitX55rQVnydP2oKiYiSvvbeDkgCeNie` |
| S1 settle after deadline | `EHhAaNGgk62KSmYm8gPJzSnqKJ2VxYYfFqQ88UhU8oM3` |

Settle check: charity placeholder balance delta **2,000,000 mist**,
exactly the 2 unpassed milestone shares (reader had earned 1,000,000).
Walrus blob `eVT5eovP5nFYjVO67X0FIt7t40ddECFE2iVD_aU7_r8`, endEpoch 673,
readback byte-identical. Seal: reader + verifier decrypt OK, wrong
signer denied (no digest exists for decrypt). Full detail: `evidence.json`.

## Known limits (honest)

- **DBUSDC leg proven live 25 Dec 2026, bid enlarged 28 Dec 2026**: operator-seeded margin bid 45 SUI @ 0.55 (digest 4D4ifMfbuu3nUKuNjKXGEYu2dcFpnDNn7RbjWtv3THDr, 12 SUI collateral, 25.5 DBUSDC borrowed, expires within 3 days, refreshed every 2 days in CI with `FORCE_BID_REFRESH=1`), depth quote selling 45 SUI fills 24.75 DBUSDC so a $20 pledge fills, swap 1 SUI to 0.55 DBUSDC (FRVdE2E9CS1p12x3ghCgggyR134hMFr85cyMxmVDweSE), 0.5 DBUSDC pledge 0x9cc65421cbed00c73e67f5ce97240ed4aad427c75c9311b73d1da9cdf4d12b65. Previous bid kept in evidence as previousBid. Evidence deepbookMargin.
  Needs DeepBook token-request form DBUSDC or seeded bid liquidity,
  then re-run `scripts/05-scenarios.ts` (it auto-selects DBUSDC if the
  deployer holds >= 0.09). Pledge swap minimum is 1 SUI.
- Charity is a placeholder; real Lofi address still needed from organisers.
- Enoki/Google sign-in proven live 27 Dec 2026 end to end (zkloginProof in evidence-api.json); flow in SPIKES.md §5.
- VerifierCap is a single server key: whoever holds it can record passes
  and extend deadlines. No multisig/timelock. AdminCap can repoint
  charity/verifier and pause creates (cannot touch existing pledges).
- `record_pass` after final deadline aborts; server must extend first
  if it was down. Settle on a fully-passed pledge aborts by design.
- Badge is non-transferable by PTB, but there is no on-chain registry
  listing badges per reader; web half indexes `BadgeMinted` events.
- Testnet only; Walrus blob expires at epoch 673; Seal testnet servers
  have no availability/persistence guarantees.

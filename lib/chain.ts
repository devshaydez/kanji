import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Transaction, coinWithBalance } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { deepbook } from "@mysten/deepbook-v3";
import {
  CHAIN_DEFAULTS,
  CLOCK_ID,
  SUI_TYPE,
  configId,
  dbusdcType,
  deepbookPackageId,
  env,
  packageId,
  pledgeCoinType,
  reviewerCapId,
  verifierCapId,
} from "./config";

/**
 * Deployed Move interface (chain/CHAIN.md is ground truth).
 * Package kanji, module kanji::pledge, generic over coin type T.
 *   create_pledge<T>(config, coin, book_id: String, milestone_count: u64,
 *     final_deadline_ms: u64, clock, ctx)
 *   record_pass<T>(cap, pledge, milestone_index: u64,
 *     transcript_hash: vector<u8>, clock, ctx)
 *   cancel<T>(pledge, clock, ctx)
 *   extend_deadline<T>(cap, pledge, new_deadline_ms: u64, ctx)
 *   settle<T>(config, pledge, clock, ctx)  // after deadline + 48h grace, no open dispute
 *   open_dispute<T>(pledge, milestone_index: u64, clock, ctx)  // reader only, holds settle
 *   resolve_dispute<T>(cap, pledge, milestone_index: u64, upheld: bool, ctx)
 *   mint_badge<T>(pledge, ctx)
 *   seal_approve_transcript<T>(id: vector<u8>, config, pledge, ctx)
 *   seal_approve_journal(id: vector<u8>, config, reader: address, ctx)
 * Equal split with remainder to the last milestone is enforced on-chain,
 * so shares and per-milestone deadlines are not sent. The charity address
 * lives in the on-chain Config, not in create_pledge. Seal identity is
 * the pledge object id hex without 0x, threshold 2.
 * Public ids default from lib/config.ts; env overrides. Testnet only.
 */
export const pkg = packageId;
export const explorerTx = (digest: string) =>
  `https://suiscan.xyz/testnet/tx/${digest}`;
export const explorerObject = (id: string) =>
  `https://suiscan.xyz/testnet/object/${id}`;

export function suiClient() {
  return new SuiGrpcClient({
    network: "testnet",
    baseUrl: env("SUI_GRPC_URL") || "https://fullnode.testnet.sui.io:443",
  });
}
export function deepbookClient(address: string) {
  return suiClient().$extend(deepbook({ address }));
}

export async function getBalances(address: string) {
  const client = suiClient();
  const sui = await client.getBalance({ owner: address });
  const out: Record<string, string> = { sui: sui.balance.balance };
  const d = await client.getBalance({ owner: address, coinType: dbusdcType() });
  out.dbusdc = d.balance.balance;
  return out;
}

export interface SwapQuote {
  /** SUI in, human units. */
  baseQuantity: number;
  /** DBUSDC the pool would pay out, human units. 0 when there are no bids. */
  quoteOut: number;
  /** SUI returned unfilled, human units. */
  baseOut: number;
  /** DEEP needed for the pool fee, human units. */
  deepRequired: number;
}

/**
 * Quote selling SUI for DBUSDC. DeepBook SDK amounts are human units:
 * getQuantityOut(poolKey, baseQuantity, quoteQuantity) with 1 meaning
 * 1 SUI, and quoteOut in DBUSDC human units (chain/scripts/02-deepbook.ts).
 */
export async function quoteSuiForDbusdc(
  address: string,
  suiAmount: number,
): Promise<SwapQuote> {
  const client = deepbookClient(address);
  const q = await client.deepbook.getQuantityOut("SUI_DBUSDC", suiAmount, 0);
  return {
    baseQuantity: q.baseQuantity,
    quoteOut: q.quoteOut,
    baseOut: q.baseOut,
    deepRequired: q.deepRequired,
  };
}

/** Withdraw free balance (never locked pledge shares) to an external Sui address. Funds draw the reader own coins, never sponsored gas. */
export function buildWithdrawTx(input: { sender: string; to: string; coin: "sui" | "dbusdc"; amountRaw: bigint }) {
  const tx = new Transaction();
  tx.setSender(input.sender);
  const coin = tx.add(coinWithBalance({ type: input.coin === "sui" ? SUI_TYPE : dbusdcType(), balance: input.amountRaw, useGasCoin: false }));
  tx.transferObjects([coin], input.to);
  return tx;
}

export async function readPledge(pledgeId: string) {
  const client = suiClient();
  return client.getObject({
    objectId: pledgeId,
    include: { json: true },
  } as never);
}

export async function readTransaction(digest: string) {
  const client = suiClient();
  return client.getTransaction({
    digest,
    include: { effects: true, events: true, objectTypes: true, balanceChanges: true },
  } as never);
}

/** Find one coin object of at least minRaw, paging through the account. */
async function pickCoin(
  address: string,
  coinType: string,
  minRaw: bigint,
): Promise<string | null> {
  const client = suiClient();
  let cursor: string | null = null;
  for (let page = 0; page < 20; page++) {
    const coins = await client.listCoins({
      owner: address,
      coinType,
      limit: 50,
      cursor,
    });
    const found = coins.objects.find((c) => BigInt(c.balance) >= minRaw);
    if (found) return found.objectId;
    if (!coins.hasNextPage || !coins.cursor) return null;
    cursor = coins.cursor;
  }
  return null;
}

export interface PledgeTxInput {
  sender: string;
  bookId: string;
  milestoneCount: number;
  finalDeadlineMs: number;
  /** SUI to sell, human units. Omit to auto-size from the live quote so
   * the swap covers the pledge. Pool minimum is 1 SUI. */
  suiAmount?: number;
  /** Least DBUSDC, human units, the swap may return. Defaults to 98 percent of the quote. */
  minQuoteOut?: number;
  /** Exact pledge size in raw units. The swapped coin is split to this
   * amount and any remainder returns to the sender, so the on-chain
   * total matches the goal exactly and can be verified on attach. */
  pledgeMicro?: number;
}
export interface BuiltPledgeTx {
  tx: Transaction;
  quote: SwapQuote;
  minQuoteOut: number;
  /** SUI the swap sells, human units, after auto-sizing. */
  suiAmount: number;
}

/**
 * One PTB for a signed-in reader: quote first, auto-size the SUI sale
 * so it covers the pledge at the live rate, buy the small DEEP pool
 * fee in the same transaction when the reader holds none, then
 * DeepBook swapExactBaseForQuote (SUI_DBUSDC), then create_pledge
 * with the swapped coin, leftovers back to the sender. Pledge funds
 * come from an explicit coin owned by the sender, never from the
 * sponsored fee coin. Plain errors, no money taken, only when the
 * pool truly cannot fill the pledge or the balance is short.
 */
export async function buildPledgeTx(input: PledgeTxInput): Promise<BuiltPledgeTx> {
  const targetDollars = input.pledgeMicro
    ? input.pledgeMicro / 1_000_000
    : input.minQuoteOut
      ? input.minQuoteOut / 0.98
      : 0;
  const rateQuote = await quoteSuiForDbusdc(input.sender, 1);
  if (!(rateQuote.quoteOut > 0)) {
    throw new Error(
      "There are no buyers for SUI in the test pool right now, so this pledge cannot be placed. No money was taken. Try the demo, or try again later.",
    );
  }
  const autoSui = targetDollars > 0
    ? Math.ceil((targetDollars / rateQuote.quoteOut) * 1.02 * 100) / 100
    : 1;
  const suiAmount = Math.max(1, input.suiAmount ?? 0, autoSui);
  const quote = await quoteSuiForDbusdc(input.sender, suiAmount);
  const minQuoteOut = input.minQuoteOut ?? quote.quoteOut * 0.98;
  if (quote.quoteOut < minQuoteOut || (targetDollars > 0 && quote.quoteOut < targetDollars)) {
    throw new Error(
      `The test pool can only fill about ${quote.quoteOut.toFixed(2)} test dollars right now, below the ${targetDollars.toFixed(2)} this pledge needs. Choose a smaller pledge or try again later. No money was taken.`,
    );
  }

  const client = deepbookClient(input.sender);
  // DEEP pool fee: use the reader's own DEEP when they hold enough,
  // otherwise buy a little with 0.5 SUI inside this same transaction.
  const deepRaw = BigInt(Math.ceil(quote.deepRequired * 1e6));
  const deepCoinId = quote.deepRequired > 0
    ? await pickCoin(input.sender, CHAIN_DEFAULTS.deepType, deepRaw)
    : null;
  const buyDeep = quote.deepRequired > 0 && !deepCoinId;
  const deepBuySui = buyDeep ? 0.5 : 0;
  let deepMinOut = 0;
  if (buyDeep) {
    const deepQuote = await client.deepbook.getQuantityOut("DEEP_SUI", 0, deepBuySui);
    if (!(deepQuote.baseOut > quote.deepRequired)) {
      throw new Error(
        "The pool fee for this swap cannot be covered right now. No money was taken. Try again later.",
      );
    }
    deepMinOut = Math.max(quote.deepRequired * 2, deepQuote.baseOut * 0.9);
  }

  const totalMist = BigInt(Math.round((suiAmount + deepBuySui) * 1e9));
  const bal = await suiClient().getBalance({ owner: input.sender });
  if (BigInt(bal.balance.balance) < totalMist) {
    throw new Error(
      `Not enough test SUI for this pledge. It needs about ${(suiAmount + deepBuySui).toFixed(2)} test SUI at the current pool rate. Claim test funds from your wallet and try again. No money was taken.`,
    );
  }

  const tx = new Transaction();
  tx.setSender(input.sender);
  const suiMist = BigInt(Math.round(suiAmount * 1e9));
  const baseCoinId = await pickCoin(input.sender, SUI_TYPE, totalMist);
  let sourceCoin;
  if (baseCoinId) {
    [sourceCoin] = tx.splitCoins(tx.object(baseCoinId), [tx.pure.u64(totalMist)]);
  } else {
    // Balance is held without one large coin object. Resolve the exact
    // amount from the sender's own balance at build time.
    // Never the gas coin: under Enoki sponsorship that is the sponsor's
    // coin, and Enoki rejects the transaction. Draw from the reader's
    // own coins and address balance instead.
    sourceCoin = tx.add(coinWithBalance({ type: SUI_TYPE, balance: totalMist, useGasCoin: false }));
  }
  let baseCoin = sourceCoin;
  const leftovers: unknown[] = [];
  let deepCoin;
  if (buyDeep) {
    const [swapCoin, deepBuyCoin] = tx.splitCoins(sourceCoin, [
      tx.pure.u64(suiMist),
      tx.pure.u64(BigInt(Math.round(deepBuySui * 1e9))),
    ]);
    baseCoin = swapCoin;
    const [deepBaseOut, deepQuoteOut, deepDeepOut] = tx.add(
      client.deepbook.deepBook.swapExactQuoteForBase({
        poolKey: "DEEP_SUI",
        amount: deepBuySui,
        deepAmount: 0,
        minOut: deepMinOut,
        quoteCoin: deepBuyCoin,
      }),
    );
    deepCoin = deepBaseOut;
    // sourceCoin is split into exactly the two swap amounts, so its
    // zero remainder must still be consumed or the PTB aborts with
    // UnusedValueWithoutDrop.
    leftovers.push(sourceCoin, deepQuoteOut, deepDeepOut);
  } else if (deepCoinId) {
    [deepCoin] = tx.splitCoins(tx.object(deepCoinId), [tx.pure.u64(deepRaw)]);
  }

  const [baseOut, quoteOutCoin, deepOut] = tx.add(
    client.deepbook.deepBook.swapExactBaseForQuote({
      poolKey: "SUI_DBUSDC",
      amount: suiAmount,
      deepAmount: quote.deepRequired,
      minOut: minQuoteOut,
      baseCoin,
      ...(deepCoin ? { deepCoin } : {}),
    }),
  );
  let pledgeCoin = quoteOutCoin;
  if (input.pledgeMicro) {
    // splitCoins returns the exact pledge coin; the original coin keeps
    // the remainder balance and goes back to the sender.
    const [exact] = tx.splitCoins(quoteOutCoin, [tx.pure.u64(BigInt(input.pledgeMicro))]);
    pledgeCoin = exact;
    leftovers.push(quoteOutCoin);
  }
  tx.moveCall({
    target: `${packageId()}::pledge::create_pledge`,
    typeArguments: [dbusdcType()],
    arguments: [
      tx.object(configId()),
      pledgeCoin,
      tx.pure.string(input.bookId),
      tx.pure.u64(BigInt(input.milestoneCount)),
      tx.pure.u64(BigInt(input.finalDeadlineMs)),
      tx.object(CLOCK_ID),
    ],
  });
  tx.transferObjects([baseOut, deepOut, ...leftovers] as never[], input.sender);
  return { tx, quote, minQuoteOut, suiAmount };
}

export interface DemoPledgeTxInput {
  sender: string;
  bookId: string;
  milestoneCount: number;
  finalDeadlineMs: number;
  /** Pledge size in mist of test SUI, split from the demo account balance. */
  amountMist: bigint;
}
/**
 * Demo pledge, placed directly in test SUI from the demo account. No swap
 * is claimed: the test pool cannot sell SUI for DBUSDC right now, and the
 * amount is small demo test money, labelled as such in API responses.
 */
export function buildDemoPledgeTx(input: DemoPledgeTxInput): Transaction {
  const tx = new Transaction();
  tx.setSender(input.sender);
  const coin = tx.add(
    coinWithBalance({ type: SUI_TYPE, balance: input.amountMist }),
  );
  tx.moveCall({
    target: `${packageId()}::pledge::create_pledge`,
    typeArguments: [SUI_TYPE],
    arguments: [
      tx.object(configId()),
      coin,
      tx.pure.string(input.bookId),
      tx.pure.u64(BigInt(input.milestoneCount)),
      tx.pure.u64(BigInt(input.finalDeadlineMs)),
      tx.object(CLOCK_ID),
    ],
  });
  return tx;
}

function pledgeTx(
  sender: string,
  fn: string,
  coinType: string | undefined,
  args: (tx: Transaction) => unknown[],
) {
  const tx = new Transaction();
  tx.setSender(sender);
  tx.moveCall({
    target: `${packageId()}::pledge::${fn}`,
    typeArguments: [coinType || pledgeCoinType()],
    arguments: args(tx) as never[],
  });
  return tx;
}

/** Settle after the final deadline. Anyone may sign. Needs the Config. */
export const buildSettleTx = (sender: string, pledgeId: string, coinType?: string) =>
  pledgeTx(sender, "settle", coinType, (tx) => [
    tx.object(configId()),
    tx.object(pledgeId),
    tx.object(CLOCK_ID),
  ]);
/** Cancel in full. Reader only, within 24 hours, nothing passed yet. */
export const buildCancelTx = (sender: string, pledgeId: string, coinType?: string) =>
  pledgeTx(sender, "cancel", coinType, (tx) => [
    tx.object(pledgeId),
    tx.object(CLOCK_ID),
  ]);
/** Mint the completion badge. Reader only, all milestones passed. No clock. */
export const buildMintBadgeTx = (sender: string, pledgeId: string, coinType?: string) =>
  pledgeTx(sender, "mint_badge", coinType, (tx) => [tx.object(pledgeId)]);
/**
 * Record a passed milestone and release its share. Signed by the verifier
 * holding the VerifierCap. Only the transcript hash goes on-chain; the
 * encrypted transcript blob id is stored in the database.
 */
export function buildRecordPassTx(
  sender: string,
  pledgeId: string,
  milestoneIndex: number,
  transcriptHashHex: string,
  coinType?: string,
) {
  return pledgeTx(sender, "record_pass", coinType, (tx) => [
    tx.object(verifierCapId()),
    tx.object(pledgeId),
    tx.pure.u64(BigInt(milestoneIndex)),
    tx.pure.vector("u8", [...Buffer.from(transcriptHashHex, "hex")]),
    tx.object(CLOCK_ID),
  ]);
}
/** Push the final deadline later. Verifier only, later-only on-chain. */
export function buildExtendDeadlineTx(
  sender: string,
  pledgeId: string,
  newDeadlineMs: number,
  coinType?: string,
) {
  return pledgeTx(sender, "extend_deadline", coinType, (tx) => [
    tx.object(verifierCapId()),
    tx.object(pledgeId),
    tx.pure.u64(BigInt(newDeadlineMs)),
  ]);
}
/** Reader opens a dispute. Reader only; holds settlement on-chain. */
export const buildOpenDisputeTx = (
  sender: string,
  pledgeId: string,
  milestoneIndex: number,
  coinType?: string,
) =>
  pledgeTx(sender, "open_dispute", coinType, (tx) => [
    tx.object(pledgeId),
    tx.pure.u64(BigInt(milestoneIndex)),
    tx.object(CLOCK_ID),
  ]);
/** Reviewer resolves a dispute. Uphold pays the share on-chain. */
export const buildResolveDisputeTx = (
  sender: string,
  pledgeId: string,
  milestoneIndex: number,
  upheld: boolean,
  coinType?: string,
) =>
  pledgeTx(sender, "resolve_dispute", coinType, (tx) => [
    tx.object(reviewerCapId()),
    tx.object(pledgeId),
    tx.pure.u64(BigInt(milestoneIndex)),
    tx.pure.bool(upheld),
  ]);
/** Seal approval call for transcript decrypt. Identity is the pledge id. */
export function buildSealApproveTx(
  sender: string,
  pledgeId: string,
  coinType?: string,
) {
  const idHex = pledgeId.replace(/^0x/, "");
  return pledgeTx(sender, "seal_approve_transcript", coinType, (tx) => [
    tx.pure.vector("u8", [...Buffer.from(idHex, "hex")]),
    tx.object(configId()),
    tx.object(pledgeId),
  ]);
}

export function keypairFromEnv(name: string): Ed25519Keypair | null {
  const secret = env(name);
  if (!secret) return null;
  try {
    return Ed25519Keypair.fromSecretKey(secret);
  } catch {
    return Ed25519Keypair.fromSecretKey(
      Uint8Array.from(Buffer.from(secret.replace(/^0x/, ""), "hex")),
    );
  }
}

export interface ExecutedTx {
  digest: string;
  explorer: string;
  created: { objectId: string; type?: string }[];
  pledgeId?: string;
  badgeId?: string;
  materialAccessId?: string;
}

/** Sign, execute, wait, and parse created pledge and badge objects. */
export async function signAndExecute(
  tx: Transaction,
  keypair: Ed25519Keypair,
): Promise<ExecutedTx> {
  const client = suiClient();
  const result = (await client.signAndExecuteTransaction({
    transaction: tx,
    signer: keypair,
    include: { effects: true, objectTypes: true, events: true, balanceChanges: true },
  })) as unknown as {
    Transaction?: Record<string, unknown>;
    FailedTransaction?: Record<string, unknown>;
  };
  const txr = (result.Transaction ?? result.FailedTransaction) as
    | {
        digest?: string;
        status?: { success?: boolean; error?: unknown };
        effects?: { changedObjects?: Record<string, unknown>[] };
        objectTypes?: Record<string, string>;
      }
    | undefined;
  const digest = txr?.digest;
  if (!digest) throw new Error("Transaction executed but no digest was returned");
  await client.waitForTransaction({ digest });
  if (txr?.status?.success !== true) {
    throw new Error(
      `Transaction ${digest} failed on testnet: ${JSON.stringify(txr?.status?.error ?? txr?.status ?? "unknown")}`,
    );
  }
  const types = txr.objectTypes ?? {};
  const created = (txr.effects?.changedObjects ?? [])
    .filter(
      (o) => o.inputState === "DoesNotExist" && o.outputState !== "DoesNotExist",
    )
    .map((o) => ({
      objectId: String(o.objectId),
      type: types[String(o.objectId)],
    }));
  return {
    digest,
    explorer: explorerTx(digest),
    created,
    pledgeId: created.find((o) => o.type?.includes("::pledge::Pledge<"))?.objectId,
    badgeId: created.find((o) => o.type?.endsWith("::pledge::Badge"))?.objectId,
    materialAccessId: created.find((o) => o.type?.endsWith("::material::MaterialAccess"))?.objectId,
  };
}

export const demoAddress = () =>
  keypairFromEnv("DEMO_ACCOUNT_SECRET_KEY")?.toSuiAddress() ?? null;
export const verifierAddress = () =>
  keypairFromEnv("VERIFIER_SECRET_KEY")?.toSuiAddress() ?? null;

/**
 * Default Seal testnet servers (chain/scripts/06-seal.ts): the Mysten
 * committee aggregator plus two independent servers, threshold 2.
 * SEAL_KEY_SERVER_IDS (comma separated object ids) overrides them.
 */
export const DEFAULT_SEAL_SERVERS = [
  {
    objectId:
      "0xb012378c9f3799fb5b1a7083da74a4069e3c3f1c93de0b27212a5799ce1e1e98",
    aggregatorUrl: "https://seal-aggregator-testnet.mystenlabs.com",
    weight: 1,
  },
  {
    objectId:
      "0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75",
    weight: 1,
  },
  {
    objectId:
      "0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8",
    weight: 1,
  },
];

export function sealServerConfigs() {
  const ids = env("SEAL_KEY_SERVER_IDS")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (ids.length) return ids.map((objectId) => ({ objectId, weight: 1 }));
  return DEFAULT_SEAL_SERVERS;
}

/**
 * Seal-encrypt a transcript under the pledge identity (pledge object id
 * hex without 0x). A fresh client per call: the client caches derived
 * keys, so reusing one across readers would leak decrypt ability.
 */
export async function sealEncryptTranscript(
  pledgeId: string,
  plaintext: string,
): Promise<Uint8Array> {
  const serverConfigs = sealServerConfigs();
  const { SealClient } = await import("@mysten/seal");
  const client = new SealClient({
    suiClient: suiClient() as never,
    serverConfigs,
    verifyKeyServers: false,
    timeout: 90_000,
  } as never);
  const idHex = pledgeId.replace(/^0x/, "");
  const { encryptedObject } = await client.encrypt({
    threshold: Math.min(2, serverConfigs.length),
    packageId: packageId(),
    id: idHex,
    data: new TextEncoder().encode(plaintext),
  });
  return encryptedObject;
}

/** Move call targets the sponsor route may pay for. */
const addrHex = (a: string) => a.replace(/^0x/, "").toLowerCase().padStart(64, "0");

/**
 * Seal-encrypt a journal note under the reader-address identity.
 * Policy: seal_approve_journal approves the reader or the verifier;
 * the API only decrypts after its own owner session check.
 */
export async function sealEncryptJournal(
  readerAddress: string,
  plaintext: string,
): Promise<Uint8Array> {
  const serverConfigs = sealServerConfigs();
  const { SealClient } = await import("@mysten/seal");
  const client = new SealClient({
    suiClient: suiClient() as never,
    serverConfigs,
    verifyKeyServers: false,
    timeout: 90_000,
  } as never);
  const { encryptedObject } = await client.encrypt({
    threshold: Math.min(2, serverConfigs.length),
    packageId: packageId(),
    id: addrHex(readerAddress),
    data: new TextEncoder().encode(plaintext),
  });
  return encryptedObject;
}

/** Seal approval PTB bytes for journal decrypt (key servers dry-run it). */
export async function buildSealApproveJournalTxBytes(
  sender: string,
  readerAddress: string,
): Promise<Uint8Array> {
  const tx = new Transaction();
  tx.setSender(sender);
  tx.moveCall({
    target: `${packageId()}::pledge::seal_approve_journal`,
    arguments: [
      tx.pure.vector("u8", [...Buffer.from(addrHex(readerAddress), "hex")]),
      tx.object(configId()),
      tx.pure.address(readerAddress),
    ],
  });
  return tx.build({ client: suiClient() as never, onlyTransactionKind: true });
}

/**
 * Decrypt a journal note with a server-held signer (verifier or the
 * demo reader). Fresh SealClient per call so cached derived keys can
 * never leak across readers. A signer that is neither the reader nor
 * the Config verifier is denied by the key servers.
 */
export async function sealDecryptJournal(
  encrypted: Uint8Array,
  readerAddress: string,
  signer: Ed25519Keypair,
): Promise<string> {
  const serverConfigs = sealServerConfigs();
  const { SealClient, SessionKey } = await import("@mysten/seal");
  const client = suiClient();
  const seal = new SealClient({
    suiClient: client as never,
    serverConfigs,
    verifyKeyServers: false,
    timeout: 90_000,
  } as never);
  const sessionKey = await SessionKey.create({
    address: signer.toSuiAddress(),
    packageId: packageId(),
    ttlMin: 10,
    signer: signer as never,
    suiClient: client as never,
  });
  const txBytes = await buildSealApproveJournalTxBytes(
    signer.toSuiAddress(),
    readerAddress,
  );
  const out = await seal.decrypt({ data: encrypted, sessionKey, txBytes });
  return new TextDecoder().decode(out);
}

export function allowedMoveCallTargets(): string[] {
  const targets = [
    "create_pledge",
    "record_pass",
    "settle",
    "cancel",
    "mint_badge",
    "extend_deadline",
    "open_dispute",
    "resolve_dispute",
    "seal_approve_transcript",
    "seal_approve_journal",
  ].map((fn) => `${packageId()}::pledge::${fn}`);
  // Both swap directions: base for quote is the pledge conversion,
  // quote for base buys the small DEEP pool fee inside the same PTB.
  targets.push(`${deepbookPackageId()}::pool::swap_exact_base_for_quote`);
  targets.push(`${deepbookPackageId()}::pool::swap_exact_quote_for_base`);
  // coinWithBalance(useGasCoin: false) resolves the reader's own
  // address balance through these framework calls.
  for (const fn of ["redeem_funds", "send_funds", "zero"])
    targets.push(`0x2::coin::${fn}`);
  for (const fn of ["create_material","add_member_operator","remove_member_operator","report_material","remove_material_operator","restore_material_operator","seal_approve_material"])
    targets.push(`${packageId()}::material::${fn}`);
  return targets;
}

/** Material access (kanji::material, package v3). Operator = verifier. */
function materialTx(sender: string, fn: string, args: (tx: Transaction) => unknown[]) {
  const tx = new Transaction();
  tx.setSender(sender);
  tx.moveCall({ target: `${packageId()}::material::${fn}`, arguments: args(tx) as never[] });
  return tx;
}
export const buildCreateMaterialTx = (sender: string, owner: string, sha256Hex: string) =>
  materialTx(sender, "create_material", (tx) => [
    tx.pure.address(owner),
    tx.pure.vector("u8", [...Buffer.from(sha256Hex, "hex")]),
  ]);
export const buildAddMaterialMemberTx = (sender: string, accessId: string, member: string) =>
  materialTx(sender, "add_member_operator", (tx) => [
    tx.object(configId()), tx.object(accessId), tx.pure.address(member),
  ]);
export const buildRemoveMaterialMemberTx = (sender: string, accessId: string, member: string) =>
  materialTx(sender, "remove_member_operator", (tx) => [
    tx.object(configId()), tx.object(accessId), tx.pure.address(member),
  ]);
export const buildReportMaterialTx = (sender: string, accessId: string) =>
  materialTx(sender, "report_material", (tx) => [tx.object(accessId)]);
export const buildRemoveMaterialTx = (sender: string, accessId: string) =>
  materialTx(sender, "remove_material_operator", (tx) => [
    tx.object(configId()), tx.object(accessId),
  ]);
export const buildRestoreMaterialTx = (sender: string, accessId: string) =>
  materialTx(sender, "restore_material_operator", (tx) => [
    tx.object(configId()), tx.object(accessId),
  ]);

/** Seal-encrypt an uploaded-material bundle under its access object id. */
export async function sealEncryptMaterial(accessObjectId: string, data: Uint8Array): Promise<Uint8Array> {
  const serverConfigs = sealServerConfigs();
  const { SealClient } = await import("@mysten/seal");
  const client = new SealClient({
    suiClient: suiClient() as never, serverConfigs, verifyKeyServers: false, timeout: 90_000,
  } as never);
  const { encryptedObject } = await client.encrypt({
    threshold: Math.min(2, serverConfigs.length),
    packageId: packageId(),
    id: accessObjectId.replace(/^0x/, ""),
    data,
  });
  return encryptedObject;
}
export async function buildSealApproveMaterialTxBytes(sender: string, accessObjectId: string): Promise<Uint8Array> {
  const tx = new Transaction();
  tx.setSender(sender);
  tx.moveCall({
    target: `${packageId()}::material::seal_approve_material`,
    arguments: [
      tx.pure.vector("u8", [...Buffer.from(accessObjectId.replace(/^0x/, ""), "hex")]),
      tx.object(configId()),
      tx.object(accessObjectId),
    ],
  });
  return tx.build({ client: suiClient() as never, onlyTransactionKind: true });
}
/** Decrypt a material bundle. Signer must pass seal_approve_material. */
export async function sealDecryptMaterial(
  encrypted: Uint8Array, accessObjectId: string, signer: Ed25519Keypair,
): Promise<Uint8Array> {
  const serverConfigs = sealServerConfigs();
  const { SealClient, SessionKey } = await import("@mysten/seal");
  const client = suiClient();
  const seal = new SealClient({
    suiClient: client as never, serverConfigs, verifyKeyServers: false, timeout: 90_000,
  } as never);
  const sessionKey = await SessionKey.create({
    address: signer.toSuiAddress(), packageId: packageId(), ttlMin: 10,
    signer: signer as never, suiClient: client as never,
  });
  const txBytes = await buildSealApproveMaterialTxBytes(signer.toSuiAddress(), accessObjectId);
  return seal.decrypt({ data: encrypted, sessionKey, txBytes });
}

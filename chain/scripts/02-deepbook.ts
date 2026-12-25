// Spike 2: DeepBookV3 testnet.
// Finding (2026-12-25): SUI_DBUSDC pool has NO bids (asks only), so selling
// SUI for DBUSDC cannot fill at any size; DEEP_DBUSDC book is empty too.
// This script therefore:
//  1. quotes SUI_DBUSDC (0.5 and 1 SUI; minSize is 1 SUI) + L2 book,
//  2. does a REAL swap SUI -> DEEP on the whitelisted DEEP_SUI pool
//     (deepAmount 0, acquires DEEP for fees),
//  3. attempts the real SUI -> DBUSDC swap (1 SUI, minOut set, DEEP fee
//     coin supplied) and records the exact on-chain outcome,
//  4. records why WAL route cannot work (exchange WAL type != pool WAL).
// SDK amounts are HUMAN units; SDK scales by coin scalar.
import { DeepBookClient, testnetCoins, testnetPools } from '@mysten/deepbook-v3';
import { Transaction } from '@mysten/sui/transactions';
import {
  makeClient, loadOrCreateKeys, keypairFor, balanceOf, execTx,
  saveEvidence, loadEvidence, explorerTx,
} from './common.js';

const client = makeClient();
const keys = loadOrCreateKeys();
const deployer = keypairFor(keys, 'deployer');
const address = keys.deployer.address;
const db = new DeepBookClient({ client: client as any, address, network: 'testnet' });

const dbusdcType = testnetCoins['DBUSDC'].type;
const deepType = testnetCoins['DEEP'].type;
console.log('deployer SUI mist', (await balanceOf(client, address)).toString());

const evidence: any = {
  pools: {
    SUI_DBUSDC: testnetPools['SUI_DBUSDC'],
    DEEP_SUI: testnetPools['DEEP_SUI'],
    DEEP_DBUSDC: testnetPools['DEEP_DBUSDC'],
    WAL_DBUSDC: testnetPools['WAL_DBUSDC'],
  },
  dbusdcCoinType: dbusdcType,
  deepCoinType: deepType,
  amountUnits: 'SDK human units (0.5 = 0.5 SUI; quoteOut in DBUSDC human; deepRequired in DEEP human)',
  at: new Date().toISOString(),
};

for (const p of ['SUI_DBUSDC', 'DEEP_SUI', 'DEEP_DBUSDC']) {
  evidence[p] = {
    bookParams: await db.poolBookParams(p).catch((e: any) => String(e?.message ?? e)),
    tradeParams: await db.poolTradeParams(p).catch((e: any) => String(e?.message ?? e)),
    whitelisted: await db.whitelisted(p).catch((e: any) => String(e?.message ?? e)),
    vaultBalances: await db.vaultBalances(p).catch((e: any) => String(e?.message ?? e)),
    level2TicksFromMid10: await (db as any).getLevel2TicksFromMid(p, 10).catch((e: any) => String(e?.message ?? e)),
  };
  console.log(p, JSON.stringify(evidence[p]).slice(0, 600));
}
evidence.suiDbusdcQuotes = {
  'getQuantityOut(0.5 SUI)': await db.getQuantityOut('SUI_DBUSDC', 0.5, 0),
  'getQuantityOutInputFee(0.5 SUI)': await db.getQuantityOutInputFee('SUI_DBUSDC', 0.5, 0).catch((e: any) => String(e?.message ?? e)),
  'getQuantityOut(1 SUI)': await db.getQuantityOut('SUI_DBUSDC', 1, 0),
  'getQuantityOut(0 quote, 5 DBUSDC in)': await db.getQuantityOut('SUI_DBUSDC', 0, 5),
};
console.log('SUI_DBUSDC quotes', evidence.suiDbusdcQuotes);

// --- Real swap: 0.5 SUI -> DEEP on whitelisted DEEP_SUI (quote = SUI in) ---
const deepQuote = await db.getQuantityOut('DEEP_SUI', 0, 0.5);
console.log('DEEP_SUI quote 0.5 SUI in', deepQuote);
evidence.deepSuiQuote05 = deepQuote;
let deepSwap: any = null;
if (deepQuote.baseOut > 0) {
  const minOut = Math.floor(deepQuote.baseOut * 0.95);
  const tx = new Transaction();
  const [baseOut, quoteOut, deepOut] = tx.add(
    db.deepBook.swapExactQuoteForBase({
      poolKey: 'DEEP_SUI', amount: 0.5, deepAmount: 0, minOut,
    }),
  );
  tx.transferObjects([baseOut, quoteOut, deepOut], address);
  const txr = await execTx(client, deployer, tx, 'swap 0.5 SUI->DEEP (DEEP_SUI, deepAmount 0)');
  deepSwap = {
    poolKey: 'DEEP_SUI', amountSuiIn: 0.5, deepAmount: 0, minOutDeep: minOut,
    quote: deepQuote, digest: txr.digest, explorer: explorerTx(txr.digest),
    balanceChanges: txr.balanceChanges,
  };
}
evidence.deepSwap = deepSwap;
evidence.deepBalanceRawAfterDeepSwap = (await balanceOf(client, address, deepType)).toString();
console.log('DEEP raw after', evidence.deepBalanceRawAfterDeepSwap);

// --- Attempted real swap: 1 SUI -> DBUSDC, minOut set, DEEP supplied ---
const attempt: any = { poolKey: 'SUI_DBUSDC', amountSui: 1, minOutDbusdc: 1.5, deepAmount: 1 };
try {
  const tx = new Transaction();
  const [baseOut, quoteOut, deepOut] = tx.add(
    db.deepBook.swapExactBaseForQuote({
      poolKey: 'SUI_DBUSDC', amount: 1, deepAmount: 1, minOut: 1.5,
    }),
  );
  tx.transferObjects([baseOut, quoteOut, deepOut], address);
  const txr = await execTx(client, deployer, tx, 'attempt swap 1 SUI->DBUSDC minOut 1.5');
  attempt.ok = true;
  attempt.digest = txr.digest;
  attempt.explorer = explorerTx(txr.digest);
  attempt.balanceChanges = txr.balanceChanges;
} catch (e: any) {
  attempt.ok = false;
  attempt.error = String(e?.message ?? e);
  console.log('SUI->DBUSDC attempt failed as quoted:', attempt.error);
}
evidence.suiDbusdcSwapAttempt = attempt;
evidence.dbusdcBalanceRawAfter = (await balanceOf(client, address, dbusdcType)).toString();
evidence.suiBalanceMistAfter = (await balanceOf(client, address)).toString();
evidence.conclusion =
  'SUI_DBUSDC testnet pool has asks but zero bids (see level2), minSize 1 SUI, so SUI->DBUSDC cannot fill; quoteOut=0 at 0.5/1/2/5/10/50/100 SUI. DEEP_DBUSDC book empty. WAL_DBUSDC has a 10 WAL bid at 0.01 but Walrus exchange WAL type 0x8270feb7375eee355e64fdb69c50abb6b5f9393a722883c1cf45f8e26048810a::wal::WAL (simulated exchange_all_for_wal) != DeepBook pool WAL type ' +
  testnetCoins['WAL'].type +
  ', so that route cannot fill either. Reliable DBUSDC source per DeepBook docs is the testnet token-request form (not submitted here per task instructions) or operator-seeded bid liquidity. Product must handle quoteOut=0 / no-bid failure and minSize.';
saveEvidence({ deepbook: evidence });
console.log('deepbook evidence saved. DBUSDC raw =', evidence.dbusdcBalanceRawAfter);

// DeepBook margin-seeded liquidity: borrow DBUSDC against faucet SUI
// collateral, place a bid on SUI_DBUSDC, then prove a real SUI->DBUSDC
// swap and a DBUSDC pledge. Operator-seeded testnet liquidity, labelled
// as such everywhere. Margin orders expire within 3 days; refresh by
// rerunning the bid leg (cancel/repay first if unwinding). While a bid
// is still live the margin leg is skipped; set FORCE_BID_REFRESH=1 to
// place a fresh bid before the live one expires (the previous bid is
// kept in evidence as previousBid).
import { Transaction } from '@mysten/sui/transactions';
import { requestSuiFromFaucetV3, getFaucetHost } from '@mysten/sui/faucet';
import { DeepBookClient, testnetCoins } from '@mysten/deepbook-v3';
// DeepBook margin contract helpers are not in the package exports map;
// import the built files directly.
// @ts-expect-error direct file import
import { margin_manager_upgraded_exports as mm } from '../../node_modules/@mysten/deepbook-v3/dist/contracts/deepbook_margin/margin_manager_upgraded.mjs';
// @ts-expect-error direct file import
import { pool_proxy_upgraded_exports as pp } from '../../node_modules/@mysten/deepbook-v3/dist/contracts/deepbook_margin/pool_proxy_upgraded.mjs';
import {
  makeClient, loadOrCreateKeys, keypairFor, balanceOf, execTx,
  saveEvidence, loadEvidence, explorerTx, CLOCK_ID, createdObjects,
} from './common.js';

const client = makeClient();
const keys = loadOrCreateKeys();
const deployer = keypairFor(keys, 'deployer');
const reader = keypairFor(keys, 'reader');
const ev = loadEvidence();
const packageId = ev.deploymentV2.packageId;
const configId = ev.deploymentV2.configId;
const DBUSDC = testnetCoins.DBUSDC.type;

const MARGIN_PKG = '0x0ad965f35189c7eca57d4718c8f5bf1b7f9f7eb4ced6d5b7aa6496a16d71e8d2';
const MARGIN_REG = '0x48d7640dfae2c6e9ceeada197a7a1643984b5a24c55a0c6c023dac77e0339f75';
const POOL = '0x1c19362ca52b8ffd7a33cee805a67d40f31e6ba303753fd3a4cfdfacea7163a5';
const SUI_MP = '0xcdbbe6a72e639b647296788e2e4b1cac5cea4246028ba388ba1332ff9a382eea';
const DBUSDC_MP = '0xf08568da93834e1ee04f09902ac7b1e78d3fdf113ab4d2106c7265e95318b14d';
const TYPES = [testnetCoins.SUI.type, DBUSDC];

async function fund(role: 'deployer' | 'reader', targetMist: bigint) {
  const host = getFaucetHost('testnet');
  let bal = await balanceOf(client, keys[role].address);
  let attempts = 0;
  while (bal < targetMist && attempts < 40) {
    attempts++;
    try {
      const r = await requestSuiFromFaucetV3({ host, recipient: keys[role].address });
      console.log(role, 'faucet ok', r.digest);
      await client.waitForTransaction({ digest: r.digest });
    } catch (e: any) {
      console.log(role, 'faucet error', e?.status, e?.message ?? e);
      if (e?.digest) { try { await client.waitForTransaction({ digest: e.digest }); } catch {} }
      await new Promise((r) => setTimeout(r, 6000));
    }
    bal = await balanceOf(client, keys[role].address);
    console.log(role, 'balance', bal.toString());
  }
  if (bal < targetMist) throw new Error(`${role} balance ${bal} below target ${targetMist}`);
  return bal;
}

const forceRefresh = process.env.FORCE_BID_REFRESH === '1';
const out: Record<string, any> = { at: new Date().toISOString(), note: 'Operator-seeded testnet liquidity: DBUSDC borrowed from DeepBook margin pool against faucet SUI collateral. Not organic market liquidity.' };
// A fresh bid deposits 12 SUI collateral, so fund past that plus gas.
await fund('deployer', forceRefresh ? 14_000_000_000n : 2_000_000_000n);
await fund('reader', 2_000_000_000n);

const dbDeployer = new DeepBookClient({ client: client as never, address: keys.deployer.address, network: 'testnet' });
out.bookBefore = await dbDeployer.getLevel2Range('SUI_DBUSDC', 0, 1000, true).catch((e: any) => String(e?.message ?? e));
out.quoteBefore = await dbDeployer.getQuantityOut('SUI_DBUSDC', 1, 0);
console.log('quote before', out.quoteBefore);
const existingBid = loadEvidence().deepbookMargin?.bid;
if (out.quoteBefore.quoteOut > 0 && existingBid && !forceRefresh) {
  console.log('bid already live, skipping margin leg');
  out.bid = existingBid;
  out.marginManager = loadEvidence().deepbookMargin.marginManager;
  out.quoteAfter = out.quoteBefore;
} else {
if (existingBid) {
  out.previousBid = existingBid;
  out.previousMarginManager = loadEvidence().deepbookMargin.marginManager;
  console.log('force refresh: placing fresh bid, previous bid kept in evidence');
}

// Margin manager: deposit 12 SUI, borrow 25.5 DBUSDC, bid 45 SUI @ 0.55.
// 45 SUI depth fills a $20 pledge (needs about 36.4 SUI at 0.55) alone.
const tx = new Transaction();
const { manager, initializer } = tx.add(dbDeployer.marginManager.newMarginManagerWithInitializer('SUI_DBUSDC'));
tx.add(dbDeployer.marginManager.depositDuringInitialization({ manager, poolKey: 'SUI_DBUSDC', coinType: 'SUI', amount: 12 }));
tx.add(mm.borrowQuote({
  package: MARGIN_PKG,
  arguments: {
    self: manager, registry: MARGIN_REG, quoteMarginPool: DBUSDC_MP,
    baseOracle: testnetCoins.SUI.priceInfoObjectId, quoteOracle: testnetCoins.DBUSDC.priceInfoObjectId,
    pool: POOL, loanAmount: 25_500_000n,
  },
  typeArguments: TYPES,
}));
tx.add(pp.placeLimitOrderV2({
  package: MARGIN_PKG,
  arguments: {
    registry: MARGIN_REG, marginManager: manager, pool: POOL,
    baseMarginPool: SUI_MP, quoteMarginPool: DBUSDC_MP,
    baseOracle: testnetCoins.SUI.priceInfoObjectId, quoteOracle: testnetCoins.DBUSDC.priceInfoObjectId,
    clientOrderId: BigInt(Date.now()), orderType: 0, selfMatchingOption: 0,
    price: 550_000n, quantity: 45_000_000_000n, isBid: true, payWithDeep: false,
    expireTimestamp: 1844674407370955161n,
  },
  typeArguments: TYPES,
}));
tx.add(dbDeployer.marginManager.shareMarginManager('SUI_DBUSDC', manager, initializer));
const bidTxr = await execTx(client, deployer, tx, 'margin borrow 25.5 DBUSDC + bid 45 SUI @0.55');
out.bid = { digest: bidTxr.digest, explorer: explorerTx(bidTxr.digest), collateralSui: 12, borrowedDbusdc: 25.5, bidPrice: 0.55, bidQuantitySui: 45 };
out.marginManager = createdObjects(bidTxr).find((o: any) => /MarginManager/.test(o.type ?? ''))?.objectId ?? null;
console.log('bid landed', out.bid, 'manager', out.marginManager);

out.quoteAfter = await dbDeployer.getQuantityOut('SUI_DBUSDC', 1, 0);
out.depthQuote45 = await dbDeployer.getQuantityOut('SUI_DBUSDC', 45, 0);
out.depthQuote20Dollar = await dbDeployer.getQuantityOut('SUI_DBUSDC', 36.37, 0);
console.log('depth quote sell 45 SUI', out.depthQuote45);
if (!(out.depthQuote45.quoteOut >= 24.75)) throw new Error(`depth below 45 SUI: ${JSON.stringify(out.depthQuote45)}`);
console.log('quote after (sell 1 SUI)', out.quoteAfter);
if (!out.quoteAfter.quoteOut || out.quoteAfter.quoteOut <= 0) throw new Error('quote still zero after bid');
saveEvidence({ deepbookMargin: out });
}

// Reader buys a little DEEP for taker fees, then swaps 1 SUI -> DBUSDC.
const dbReader = new DeepBookClient({ client: client as never, address: keys.reader.address, network: 'testnet' });
const deepQuote = await dbReader.getQuantityOut('DEEP_SUI', 0, 0.5);
console.log('DEEP quote for 0.5 SUI', deepQuote);
const deepTx = new Transaction();
const [deepBaseOut, deepQuoteOut, deepDeepOut] = deepTx.add(dbReader.deepBook.swapExactQuoteForBase({
  poolKey: 'DEEP_SUI', amount: 0.5, deepAmount: 0,
  minOut: Math.floor((deepQuote.baseOut ?? 0) * 0.95 * 1e6) / 1e6,
}));
deepTx.transferObjects([deepBaseOut, deepQuoteOut, deepDeepOut], keys.reader.address);
const deepTxr = await execTx(client, reader, deepTx, 'reader buy DEEP with 0.5 SUI');
out.deepBuy = { digest: deepTxr.digest, explorer: explorerTx(deepTxr.digest) };

const quote = await dbReader.getQuantityOut('SUI_DBUSDC', 1, 0);
const swapTx = new Transaction();
const [swapBaseOut, swapQuoteOut, swapDeepOut] = swapTx.add(dbReader.deepBook.swapExactBaseForQuote({
  poolKey: 'SUI_DBUSDC', amount: 1, deepAmount: quote.deepRequired,
  minOut: Math.floor(quote.quoteOut * 0.98 * 1e6) / 1e6,
}));
swapTx.transferObjects([swapBaseOut, swapQuoteOut, swapDeepOut], keys.reader.address);
const swapTxr = await execTx(client, reader, swapTx, 'reader swap 1 SUI -> DBUSDC');
out.swap = { digest: swapTxr.digest, explorer: explorerTx(swapTxr.digest), quote };
console.log('swap landed', out.swap);

// Pledge 0.5 DBUSDC from the swapped funds.
const coins = await client.listCoins({ owner: keys.reader.address, coinType: DBUSDC });
const coin = coins.objects.find((c: any) => BigInt(c.balance) >= 500_000n);
if (!coin) throw new Error(`reader DBUSDC coins insufficient: ${JSON.stringify(coins.objects.map((c: any) => c.balance))}`);
const pledgeTx = new Transaction();
const [pledgeCoin] = pledgeTx.splitCoins(pledgeTx.object(coin.objectId), [500_000n]);
pledgeTx.moveCall({
  target: `${packageId}::pledge::create_pledge`,
  typeArguments: [DBUSDC],
  arguments: [pledgeTx.object(configId), pledgeCoin, pledgeTx.pure.string('yellow-wallpaper'), pledgeTx.pure.u64(2), pledgeTx.pure.u64(Date.now() + 86_400_000), pledgeTx.object(CLOCK_ID)],
});
const pledgeTxr = await execTx(client, reader, pledgeTx, 'create_pledge 0.5 DBUSDC');
out.dbusdcPledge = {
  digest: pledgeTxr.digest, explorer: explorerTx(pledgeTxr.digest),
  pledgeId: createdObjects(pledgeTxr).find((o: any) => /Pledge/.test(o.type ?? ''))?.objectId ?? null,
  amountRaw: '500000', coinType: DBUSDC,
};
console.log('dbusdc pledge', out.dbusdcPledge);

saveEvidence({ deepbookMargin: out });
console.log('evidence saved');

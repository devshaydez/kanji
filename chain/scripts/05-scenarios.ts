// Live testnet scenarios against the deployed kanji::pledge package.
// Uses DBUSDC from the DeepBook swap (generic T = DBUSDC type). If the
// deployer holds no DBUSDC, falls back to SUI as T and labels it honestly.
//  (i)   create 3-milestone pledge, short deadline -> record_pass 0 ->
//        extend_deadline -> wait past deadline -> settle (anyone) ->
//        charity placeholder receives exactly the unpassed remainder
//  (ii)  second pledge -> cancel within 24h -> full refund
//  (iii) third pledge -> all milestones passed -> mint_badge
import { createHash } from 'node:crypto';
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import { testnetCoins } from '@mysten/deepbook-v3';
import {
  CLOCK_ID, SUI_TYPE, makeClient, loadOrCreateKeys, keypairFor, balanceOf,
  execTx, createdObjects, saveEvidence, loadEvidence, explorerTx, explorerObject,
} from './common.js';

const client = makeClient();
const keys = loadOrCreateKeys();
const deployer = keypairFor(keys, 'deployer');
const reader = keypairFor(keys, 'reader');
const verifier = keypairFor(keys, 'verifier');
const ev = loadEvidence();
const { packageId, configId, verifierCapId } = ev.deployment ?? {};
if (!packageId) throw new Error('no deployment in evidence.json; deploy first');

const DBUSDC = testnetCoins['DBUSDC'].type;
const deployerDbusdc = await balanceOf(client, keys.deployer.address, DBUSDC);
const useDbusdc = deployerDbusdc >= 90_000n; // >= 0.09 DBUSDC
const T = useDbusdc ? DBUSDC : SUI_TYPE;
console.log('deployer DBUSDC raw', deployerDbusdc.toString(), 'using T =', T);

// Amounts (raw units). DBUSDC: 30_000 = 0.03 per pledge. SUI fallback: 3_000_000 mist.
const PLEDGE_AMOUNT = useDbusdc ? 30_000n : 3_000_000n;

const steps: any[] = [];
async function step(label: string, signer: any, tx: Transaction) {
  const txr = await execTx(client, signer, tx, label);
  steps.push({
    label, digest: txr.digest, explorer: explorerTx(txr.digest),
    balanceChanges: txr.balanceChanges,
    events: (txr.events ?? []).map((e: any) => ({ type: e.eventType, json: e.json })),
    created: createdObjects(txr),
  });
  return txr;
}
const pledgeIdOf = (txr: any) =>
  createdObjects(txr).find((o) => o.type?.includes('::pledge::Pledge<'))?.objectId;

// Fund reader with pledge coin from deployer (swap proceeds).
{
  const tx = new Transaction();
  const coin = tx.add(coinWithBalance({ type: T, balance: PLEDGE_AMOUNT * 3n }));
  tx.transferObjects([coin], keys.reader.address);
  await step(`fund reader with ${PLEDGE_AMOUNT * 3n} raw ${useDbusdc ? 'DBUSDC' : 'SUI'}`, deployer, tx);
}
const charityBefore = await balanceOf(client, keys.charityPlaceholder.address, T);
const readerBefore = await balanceOf(client, keys.reader.address, T);
console.log('charity before', charityBefore.toString(), 'reader before', readerBefore.toString());

function createPledgeTx(bookId: string, milestones: number, deadlineMs: number) {
  const tx = new Transaction();
  const coin = tx.add(coinWithBalance({ type: T, balance: PLEDGE_AMOUNT }));
  tx.moveCall({
    target: `${packageId}::pledge::create_pledge`,
    typeArguments: [T],
    arguments: [
      tx.object(configId), coin, tx.pure.string(bookId),
      tx.pure.u64(milestones), tx.pure.u64(deadlineMs), tx.object(CLOCK_ID),
    ],
  });
  return tx;
}
const hash = (s: string) => [...createHash('sha256').update(s).digest()];

// --- (i) pass one, extend, settle after deadline ---
const deadline1 = Date.now() + 90_000;
const create1 = await step('scenario1 create_pledge 3 milestones, deadline +90s', reader,
  createPledgeTx('pride-and-prejudice', 3, deadline1));
const pledge1 = pledgeIdOf(create1);
console.log('pledge1', pledge1);

{
  const tx = new Transaction();
  tx.moveCall({
    target: `${packageId}::pledge::record_pass`,
    typeArguments: [T],
    arguments: [
      tx.object(verifierCapId), tx.object(pledge1), tx.pure.u64(0),
      tx.pure.vector('u8', hash('kanji transcript scenario1 milestone0')),
      tx.object(CLOCK_ID),
    ],
  });
  await step('scenario1 record_pass milestone 0 (verifier)', verifier, tx);
}
const extendedDeadline = deadline1 + 30_000;
{
  const tx = new Transaction();
  tx.moveCall({
    target: `${packageId}::pledge::extend_deadline`,
    typeArguments: [T],
    arguments: [tx.object(verifierCapId), tx.object(pledge1), tx.pure.u64(extendedDeadline)],
  });
  await step('scenario1 extend_deadline +30s (verifier)', verifier, tx);
}

// --- (ii) cancel within 24h (while scenario1 clock runs) ---
const create2 = await step('scenario2 create_pledge 2 milestones', reader,
  createPledgeTx('alice-in-wonderland', 2, Date.now() + 7 * 86_400_000));
const pledge2 = pledgeIdOf(create2);
{
  const tx = new Transaction();
  tx.moveCall({
    target: `${packageId}::pledge::cancel`,
    typeArguments: [T],
    arguments: [tx.object(pledge2), tx.object(CLOCK_ID)],
  });
  await step('scenario2 cancel within 24h (reader)', reader, tx);
}

// --- (iii) all passed + badge ---
const create3 = await step('scenario3 create_pledge 2 milestones', reader,
  createPledgeTx('the-time-machine', 2, Date.now() + 7 * 86_400_000));
const pledge3 = pledgeIdOf(create3);
for (const idx of [0, 1]) {
  const tx = new Transaction();
  tx.moveCall({
    target: `${packageId}::pledge::record_pass`,
    typeArguments: [T],
    arguments: [
      tx.object(verifierCapId), tx.object(pledge3), tx.pure.u64(idx),
      tx.pure.vector('u8', hash(`kanji transcript scenario3 milestone${idx}`)),
      tx.object(CLOCK_ID),
    ],
  });
  await step(`scenario3 record_pass milestone ${idx} (verifier)`, verifier, tx);
}
let badgeId: string | undefined;
{
  const tx = new Transaction();
  tx.moveCall({
    target: `${packageId}::pledge::mint_badge`,
    typeArguments: [T],
    arguments: [tx.object(pledge3)],
  });
  const txr = await step('scenario3 mint_badge (reader)', reader, tx);
  badgeId = createdObjects(txr).find((o) => o.type?.endsWith('::pledge::Badge'))?.objectId;
  console.log('badge', badgeId);
}

// --- settle scenario1 after extended deadline ---
const waitMs = extendedDeadline - Date.now() + 3_000;
if (waitMs > 0) {
  console.log(`waiting ${Math.ceil(waitMs / 1000)}s for scenario1 deadline...`);
  await new Promise((r) => setTimeout(r, waitMs));
}
{
  const tx = new Transaction();
  tx.moveCall({
    target: `${packageId}::pledge::settle`,
    typeArguments: [T],
    arguments: [tx.object(configId), tx.object(pledge1), tx.object(CLOCK_ID)],
  });
  // Anyone may settle: use deployer (not reader, not verifier).
  await step('scenario1 settle after deadline (anyone: deployer)', deployer, tx);
}

const charityAfter = await balanceOf(client, keys.charityPlaceholder.address, T);
const readerAfter = await balanceOf(client, keys.reader.address, T);
const expectedCharity = (PLEDGE_AMOUNT / 3n) * 2n + (PLEDGE_AMOUNT % 3n);
console.log('charity delta', (charityAfter - charityBefore).toString(), 'expected', expectedCharity.toString());
console.log('reader delta', (readerAfter - readerBefore).toString());

saveEvidence({
  scenarios: {
    coinTypeT: T,
    coinLabel: useDbusdc ? 'DBUSDC from DeepBook swap' : 'SUI fallback (swap produced no usable DBUSDC)',
    pledgeAmountRaw: PLEDGE_AMOUNT.toString(),
    pledge1, pledge1Explorer: pledge1 ? explorerObject(pledge1) : null,
    pledge2, pledge3, badgeId: badgeId ?? null,
    charityBalanceBeforeRaw: charityBefore.toString(),
    charityBalanceAfterRaw: charityAfter.toString(),
    charityDeltaRaw: (charityAfter - charityBefore).toString(),
    expectedCharityDeltaRaw: expectedCharity.toString(),
    charityDeltaMatches: charityAfter - charityBefore === expectedCharity,
    readerBalanceBeforeRaw: readerBefore.toString(),
    readerBalanceAfterRaw: readerAfter.toString(),
    steps,
    at: new Date().toISOString(),
  },
});
console.log('scenarios evidence saved');

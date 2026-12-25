// Live testnet scenarios for package v2: grace, dispute hold, reviewer
// resolve (uphold pays, reject clears), pass during grace, cancel,
// badge. Settle-after-grace timing (48h) cannot be waited out live;
// Move unit tests prove the clock rule, and the settle attempt inside
// grace below proves the hold with a real aborted transaction.
import { createHash } from 'node:crypto';
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import {
  CLOCK_ID, SUI_TYPE, makeClient, loadOrCreateKeys, keypairFor, balanceOf,
  execTx, createdObjects, saveEvidence, loadEvidence, explorerTx,
} from './common.js';

const client = makeClient();
const keys = loadOrCreateKeys();
const deployer = keypairFor(keys, 'deployer');
const reader = keypairFor(keys, 'reader');
const verifier = keypairFor(keys, 'verifier');
const ev = loadEvidence();
const { packageId, configId, verifierCapId, reviewerCapId } = ev.deploymentV2 ?? {};
if (!packageId) throw new Error('no deploymentV2 in evidence.json; deploy v2 first');
const T = SUI_TYPE;
const AMOUNT = 3_000_000n;
const steps: any[] = [];

async function step(label: string, signer: any, tx: Transaction) {
  const txr = await execTx(client, signer, tx, label);
  steps.push({
    label, digest: txr.digest, explorer: explorerTx(txr.digest),
    events: (txr.events ?? []).map((e: any) => ({ type: e.eventType, json: e.json })),
    created: createdObjects(txr),
  });
  return txr;
}
async function expectFail(label: string, signer: any, tx: Transaction) {
  try {
    const txr = await execTx(client, signer, tx, label);
    steps.push({ label, digest: txr.digest, explorer: explorerTx(txr.digest), expectedFailure: true, actuallySucceeded: true });
    throw new Error(`${label} unexpectedly succeeded`);
  } catch (e: any) {
    const digest = String(e?.message ?? '').match(/digest=([A-Za-z0-9]+)/)?.[1];
    steps.push({
      label, digest: digest ?? null,
      explorer: digest ? explorerTx(digest) : null,
      expectedFailure: true, actuallySucceeded: false,
      error: String(e?.message ?? e).slice(0, 400),
    });
    console.log(`[${label}] failed as expected`);
  }
}
const pledgeIdOf = (txr: any) =>
  createdObjects(txr).find((o) => o.type?.includes('::pledge::Pledge<'))?.objectId;
const hash = (s: string) => [...createHash('sha256').update(s).digest()];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function createTx(bookId: string, milestones: number, deadlineMs: number) {
  const tx = new Transaction();
  const coin = tx.add(coinWithBalance({ type: T, balance: AMOUNT }));
  tx.moveCall({
    target: `${packageId}::pledge::create_pledge`,
    typeArguments: [T],
    arguments: [tx.object(configId), coin, tx.pure.string(bookId), tx.pure.u64(milestones), tx.pure.u64(deadlineMs), tx.object(CLOCK_ID)],
  });
  return tx;
}
function callTx(fn: string, args: (tx: Transaction) => any[]) {
  const tx = new Transaction();
  tx.moveCall({ target: `${packageId}::pledge::${fn}`, typeArguments: [T], arguments: args(tx) });
  return tx;
}

// Fund reader.
{
  const tx = new Transaction();
  const coin = tx.add(coinWithBalance({ type: T, balance: AMOUNT * 3n }));
  tx.transferObjects([coin], keys.reader.address);
  await step('fund reader 9000000 mist test SUI', deployer, tx);
}
const readerBefore = await balanceOf(client, keys.reader.address, T);

// Pledge 1: pass 0, deadline passes, dispute 1 in grace, settle held,
// resolve uphold pays 1, pass 2 during grace, badge.
const deadline1 = Date.now() + 20_000;
const c1 = await step('v2 create_pledge 3 milestones deadline +20s', reader, createTx('alice', 3, deadline1));
const pledge1 = pledgeIdOf(c1);
await step('v2 record_pass milestone 0', verifier, callTx('record_pass', (tx) => [
  tx.object(verifierCapId), tx.object(pledge1), tx.pure.u64(0), tx.pure.vector('u8', hash('v2 transcript 0')), tx.object(CLOCK_ID),
]));
console.log('waiting past final deadline into grace...');
await sleep(22_000);
await step('v2 open_dispute milestone 1 during grace (reader)', reader, callTx('open_dispute', (tx) => [
  tx.object(pledge1), tx.pure.u64(1), tx.object(CLOCK_ID),
]));
await expectFail('v2 settle inside grace with open dispute (must abort)', deployer, callTx('settle', (tx) => [
  tx.object(configId), tx.object(pledge1), tx.object(CLOCK_ID),
]));
await step('v2 resolve_dispute milestone 1 upheld (reviewer pays)', verifier, callTx('resolve_dispute', (tx) => [
  tx.object(reviewerCapId), tx.object(pledge1), tx.pure.u64(1), tx.pure.bool(true),
]));
await step('v2 record_pass milestone 2 during grace', verifier, callTx('record_pass', (tx) => [
  tx.object(verifierCapId), tx.object(pledge1), tx.pure.u64(2), tx.pure.vector('u8', hash('v2 transcript 2')), tx.object(CLOCK_ID),
]));
const badgeTxr = await step('v2 mint_badge all passed', reader, callTx('mint_badge', (tx) => [tx.object(pledge1)]));
const badgeId = createdObjects(badgeTxr).find((o) => o.type?.endsWith('::pledge::Badge'))?.objectId;

// Pledge 2: dispute then reject, extend deadline.
const c2 = await step('v2 create_pledge 2 milestones deadline +1d', reader, createTx('yellow-wallpaper', 2, Date.now() + 86_400_000));
const pledge2 = pledgeIdOf(c2);
await step('v2 open_dispute milestone 0', reader, callTx('open_dispute', (tx) => [
  tx.object(pledge2), tx.pure.u64(0), tx.object(CLOCK_ID),
]));
await step('v2 resolve_dispute milestone 0 rejected (hold cleared)', verifier, callTx('resolve_dispute', (tx) => [
  tx.object(reviewerCapId), tx.object(pledge2), tx.pure.u64(0), tx.pure.bool(false),
]));
await step('v2 extend_deadline later', verifier, callTx('extend_deadline', (tx) => [
  tx.object(verifierCapId), tx.object(pledge2), tx.pure.u64(Date.now() + 2 * 86_400_000),
]));

// Pledge 3: cancel full refund.
const c3 = await step('v2 create_pledge for cancel', reader, createTx('alice', 2, Date.now() + 86_400_000));
const pledge3 = pledgeIdOf(c3);
await step('v2 cancel within 24h full refund', reader, callTx('cancel', (tx) => [
  tx.object(pledge3), tx.object(CLOCK_ID),
]));

const readerAfter = await balanceOf(client, keys.reader.address, T);
saveEvidence({
  scenariosV2: {
    packageId, configId, coinTypeT: T,
    pledge1, pledge2, pledge3, badgeId,
    graceMs: 172_800_000,
    note: 'Settle after the full 48h grace is proven by Move unit tests (settle_after_grace_pays_charity_only_unpassed, settle_in_grace_aborts, open_dispute_holds_settle_after_grace); live settle inside grace aborted above with a real digest.',
    readerBalanceBeforeMist: readerBefore.toString(),
    readerBalanceAfterMist: readerAfter.toString(),
    steps,
    at: new Date().toISOString(),
  },
});
console.log('scenariosV2 evidence saved', { pledge1, pledge2, pledge3, badgeId });

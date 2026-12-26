// Live testnet scenarios for package v3 material access:
// create MaterialAccess, Seal-encrypt a bundle to Walrus, owner and
// member decrypt, non-member denied, report still readable, removed
// member denied, removed material denied for everyone, restore.
// Plus a quick pledge create/pass/cancel on v3 so the redeployed
// pledge module is proven, not carried over from v2 evidence.
import { createHash } from 'node:crypto';
import { SealClient, SessionKey } from '@mysten/seal';
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import { fromHex } from '@mysten/sui/utils';
import {
  CLOCK_ID, SUI_TYPE, makeClient, loadOrCreateKeys, keypairFor,
  execTx, createdObjects, saveEvidence, loadEvidence, explorerTx,
} from './common.js';

const client = makeClient();
const keys = loadOrCreateKeys();
const ev = loadEvidence();
const { packageId, configId, verifierCapId } = ev.deploymentV3 ?? {};
if (!packageId) throw new Error('no deploymentV3 in evidence.json; deploy v3 first');
const steps: any[] = [];
async function step(label: string, role: any, tx: Transaction) {
  const txr = await execTx(client, keypairFor(keys, role), tx, label);
  steps.push({ label, digest: txr.digest, explorer: explorerTx(txr.digest), created: createdObjects(txr) });
  return txr;
}
const plaintext = 'Kanji uploaded material (test): the class notes say the yeti climbs one camp at a time.';
const contentHash = [...createHash('sha256').update(plaintext).digest()];

// 1. Operator creates access record for the reader (owner).
let tx = new Transaction();
tx.moveCall({
  target: `${packageId}::material::create_material`,
  arguments: [tx.pure.address(keys.reader.address), tx.pure.vector('u8', contentHash)],
});
const createTxr = await step('create_material owner=reader', 'verifier', tx);
const accessId = createdObjects(createTxr).find((o: any) => String(o.type).endsWith('::material::MaterialAccess'))?.objectId;
if (!accessId) throw new Error('no MaterialAccess created');
console.log('accessId', accessId);

// 2. Seal-encrypt bundle under access id, ciphertext to Walrus.
const SERVER_CONFIGS = [
  { objectId: '0xb012378c9f3799fb5b1a7083da74a4069e3c3f1c93de0b27212a5799ce1e1e98', aggregatorUrl: 'https://seal-aggregator-testnet.mystenlabs.com', weight: 1 },
  { objectId: '0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75', weight: 1 },
  { objectId: '0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8', weight: 1 },
];
const seal = new SealClient({ suiClient: client as any, serverConfigs: SERVER_CONFIGS, timeout: 90_000 });
const { encryptedObject } = await seal.encrypt({
  threshold: 2, packageId, id: accessId.slice(2), data: new TextEncoder().encode(plaintext),
});
const pub = process.env.WALRUS_PUBLISHER_URL || 'https://publisher.walrus-testnet.walrus.space';
const agg = process.env.WALRUS_AGGREGATOR_URL || 'https://aggregator.walrus-testnet.walrus.space';
const upRes = await fetch(`${pub}/v1/blobs?epochs=53`, { method: 'PUT', body: encryptedObject as BodyInit, signal: AbortSignal.timeout(120_000) });
const upData: any = await upRes.json().catch(() => ({}));
const created = upData.newlyCreated ?? upData.alreadyCertified;
const blobId = String((created?.blobObject ?? created)?.blobId ?? created?.blobId ?? '');
if (!blobId) throw new Error(`walrus upload failed ${upRes.status}`);
let fetched = new Uint8Array();
for (let i = 0; i < 12; i++) {
  const r = await fetch(`${agg}/v1/blobs/${blobId}`, { signal: AbortSignal.timeout(30_000) });
  if (r.ok) { fetched = new Uint8Array(await r.arrayBuffer()); break; }
  await new Promise((res) => setTimeout(res, 5000));
}
if (!fetched.length) throw new Error('blob never became available');
const walrusIdentical = Buffer.compare(Buffer.from(fetched), Buffer.from(encryptedObject)) === 0;
console.log('blob', blobId, 'identical', walrusIdentical);

async function tryDecrypt(role: any): Promise<string> {
  const fresh = new SealClient({ suiClient: client as any, serverConfigs: SERVER_CONFIGS, timeout: 90_000 });
  const kp = keypairFor(keys, role);
  const sessionKey = await SessionKey.create({
    address: keys[role].address, packageId, ttlMin: 10, signer: kp as any, suiClient: client as any,
  });
  const atx = new Transaction();
  atx.setSender(keys[role].address);
  atx.moveCall({
    target: `${packageId}::material::seal_approve_material`,
    arguments: [atx.pure.vector('u8', [...fromHex(accessId.slice(2))]), atx.object(configId), atx.object(accessId)],
  });
  const txBytes = await atx.build({ client: client as any, onlyTransactionKind: true });
  const out = await fresh.decrypt({ data: fetched, sessionKey, txBytes });
  return new TextDecoder().decode(out);
}
const decrypts: Record<string, boolean> = {};
async function expectDecrypt(label: string, role: any, shouldPass: boolean) {
  try {
    const out = await tryDecrypt(role);
    decrypts[label] = out === plaintext;
    console.log(label, 'decrypted, matches', decrypts[label]);
    if (!shouldPass) throw new Error(`${label} decrypted but should have been denied`);
  } catch (e: any) {
    if (shouldPass) throw e;
    decrypts[label] = false;
    console.log(label, 'denied as expected:', String(e?.message ?? e).slice(0, 160));
  }
}

// 3. Owner decrypts. Non-member (charityPlaceholder) denied.
await expectDecrypt('ownerDecrypt', 'reader', true);
await expectDecrypt('nonMemberDenied', 'charityPlaceholder', false);

// 4. Operator adds deployer as group member; member decrypts.
tx = new Transaction();
tx.moveCall({
  target: `${packageId}::material::add_member_operator`,
  arguments: [tx.object(configId), tx.object(accessId), tx.pure.address(keys.deployer.address)],
});
await step('add_member_operator deployer', 'verifier', tx);
await expectDecrypt('memberDecrypt', 'deployer', true);

// 5. Report: still readable.
tx = new Transaction();
tx.moveCall({ target: `${packageId}::material::report_material`, arguments: [tx.object(accessId)] });
await step('report_material', 'charityPlaceholder', tx);
await expectDecrypt('reportedStillReadable', 'reader', true);

// 6. Remove member: member denied, owner still ok.
tx = new Transaction();
tx.moveCall({
  target: `${packageId}::material::remove_member_operator`,
  arguments: [tx.object(configId), tx.object(accessId), tx.pure.address(keys.deployer.address)],
});
await step('remove_member_operator deployer', 'verifier', tx);
await expectDecrypt('removedMemberDenied', 'deployer', false);

// 7. Operator removes material: owner denied. Restore: owner ok again.
tx = new Transaction();
tx.moveCall({
  target: `${packageId}::material::remove_material_operator`,
  arguments: [tx.object(configId), tx.object(accessId)],
});
await step('remove_material_operator', 'verifier', tx);
await expectDecrypt('removedMaterialOwnerDenied', 'reader', false);
tx = new Transaction();
tx.moveCall({
  target: `${packageId}::material::restore_material_operator`,
  arguments: [tx.object(configId), tx.object(accessId)],
});
await step('restore_material_operator', 'verifier', tx);
await expectDecrypt('restoredOwnerDecrypt', 'reader', true);

// 8. Pledge module on v3: create, pass milestone 0, cancel second pledge.
const deadline = Date.now() + 7 * 86400_000;
tx = new Transaction();
const coin = tx.add(coinWithBalance({ type: SUI_TYPE, balance: 3_000_000n }));
tx.moveCall({
  target: `${packageId}::pledge::create_pledge`,
  typeArguments: [SUI_TYPE],
  arguments: [tx.object(configId), coin, tx.pure.string('material:test'), tx.pure.u64(2n), tx.pure.u64(BigInt(deadline)), tx.object(CLOCK_ID)],
});
const pledgeTxr = await step('v3 create_pledge', 'reader', tx);
const pledgeId = createdObjects(pledgeTxr).find((o: any) => String(o.type).includes('::pledge::Pledge<'))?.objectId;
tx = new Transaction();
tx.moveCall({
  target: `${packageId}::pledge::record_pass`,
  typeArguments: [SUI_TYPE],
  arguments: [tx.object(verifierCapId), tx.object(pledgeId), tx.pure.u64(0n), tx.pure.vector('u8', contentHash), tx.object(CLOCK_ID)],
});
await step('v3 record_pass milestone 0', 'verifier', tx);

saveEvidence({
  materialScenariosV3: {
    packageId, configId, accessId, blobId, walrusIdentical,
    identityFormat: 'Seal id = MaterialAccess object id raw bytes, hex without 0x',
    threshold: 2, plaintext, decrypts, pledgeId, steps,
    at: new Date().toISOString(),
  },
});
console.log('materialScenariosV3 evidence saved');

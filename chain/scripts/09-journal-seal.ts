// Journal Seal round trip against package v2 seal_approve_journal.
// Identity = reader address raw bytes. Reader and verifier may
// decrypt; deployer (neither) must be denied. Ciphertext goes to
// Walrus and is fetched back before decrypting.
import { SealClient, SessionKey } from '@mysten/seal';
import { Transaction } from '@mysten/sui/transactions';
import { fromHex } from '@mysten/sui/utils';
import {
  makeClient, loadOrCreateKeys, keypairFor, saveEvidence, loadEvidence,
} from './common.js';

const client = makeClient();
const keys = loadOrCreateKeys();
const ev = loadEvidence();
const { packageId, configId } = ev.deploymentV2 ?? {};
if (!packageId) throw new Error('need deploymentV2');
const readerAddress = keys.reader.address;
const idHex = readerAddress.slice(2);
const plaintext = 'Kanji journal note (test): Alice chapter one, the rabbit hole felt like a deadline.';
const SERVER_CONFIGS = [
  { objectId: '0xb012378c9f3799fb5b1a7083da74a4069e3c3f1c93de0b27212a5799ce1e1e98', aggregatorUrl: 'https://seal-aggregator-testnet.mystenlabs.com', weight: 1 },
  { objectId: '0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75', weight: 1 },
  { objectId: '0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8', weight: 1 },
];
const seal = new SealClient({ suiClient: client as any, serverConfigs: SERVER_CONFIGS, timeout: 90_000 });
const { encryptedObject } = await seal.encrypt({
  threshold: 2, packageId, id: idHex, data: new TextEncoder().encode(plaintext),
});
console.log('journal encrypted bytes', encryptedObject.length);

const pub = process.env.WALRUS_PUBLISHER_URL || 'https://publisher.walrus-testnet.walrus.space';
const agg = process.env.WALRUS_AGGREGATOR_URL || 'https://aggregator.walrus-testnet.walrus.space';
const upRes = await fetch(`${pub}/v1/blobs?epochs=53`, { method: 'PUT', body: encryptedObject as BodyInit, signal: AbortSignal.timeout(120_000) });
const upData: any = await upRes.json().catch(() => ({}));
const created = upData.newlyCreated ?? upData.alreadyCertified;
const blobObject = created?.blobObject ?? created;
const blobId = String(blobObject?.blobId ?? created?.blobId ?? '');
if (!blobId) throw new Error(`walrus upload failed ${upRes.status}`);
console.log('journal blob', blobId);
let fetched = new Uint8Array();
for (let i = 0; i < 12; i++) {
  const r = await fetch(`${agg}/v1/blobs/${blobId}`, { signal: AbortSignal.timeout(30_000) });
  if (r.ok) { fetched = new Uint8Array(await r.arrayBuffer()); break; }
  console.log('blob not yet available, retrying', r.status);
  await new Promise((res) => setTimeout(res, 5000));
}
if (!fetched.length) throw new Error('blob never became available from aggregator');
console.log('fetched bytes', fetched.length, 'identical', Buffer.compare(Buffer.from(fetched), Buffer.from(encryptedObject)) === 0);

async function approveTxBytes(sender: string): Promise<Uint8Array> {
  const tx = new Transaction();
  tx.setSender(sender);
  tx.moveCall({
    target: `${packageId}::pledge::seal_approve_journal`,
    arguments: [tx.pure.vector('u8', [...fromHex(idHex)]), tx.object(configId), tx.pure.address(readerAddress)],
  });
  return tx.build({ client: client as any, onlyTransactionKind: true });
}
async function tryDecrypt(role: 'reader' | 'verifier' | 'deployer') {
  const fresh = new SealClient({ suiClient: client as any, serverConfigs: SERVER_CONFIGS, timeout: 90_000 });
  const kp = keypairFor(keys, role);
  const sessionKey = await SessionKey.create({
    address: keys[role].address, packageId, ttlMin: 10, signer: kp as any, suiClient: client as any,
  });
  const txBytes = await approveTxBytes(keys[role].address);
  const out = await fresh.decrypt({ data: fetched, sessionKey, txBytes });
  return new TextDecoder().decode(out);
}

const result: any = {
  packageId, configId, readerAddress, blobId,
  identityFormat: 'Seal id = reader address raw 32 bytes, hex without 0x',
  threshold: 2, plaintext, encryptedBytesLength: encryptedObject.length,
  walrusFetchIdentical: Buffer.compare(Buffer.from(fetched), Buffer.from(encryptedObject)) === 0,
  at: new Date().toISOString(),
};
result.readerDecryptMatches = (await tryDecrypt('reader')) === plaintext;
console.log('reader decrypt matches', result.readerDecryptMatches);
result.verifierDecryptMatches = (await tryDecrypt('verifier')) === plaintext;
console.log('verifier decrypt matches', result.verifierDecryptMatches);
try {
  const wrong = await tryDecrypt('deployer');
  result.wrongSignerFailed = false;
  result.wrongSignerDecrypt = wrong;
  console.log('WRONG SIGNER DECRYPTED (bad)');
} catch (e: any) {
  result.wrongSignerFailed = true;
  result.wrongSignerError = String(e?.message ?? e).slice(0, 500);
  console.log('wrong signer denied as expected');
}
saveEvidence({ journalSeal: result });
console.log('journal seal evidence saved');
if (!result.readerDecryptMatches || !result.wrongSignerFailed) process.exitCode = 2;

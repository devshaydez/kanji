// Deploy Move package to testnet via TS SDK publish of compiled bytecode
// (move/build/kanji/bytecode_modules/pledge.mv from `sui move build`).
// Note: `sui client publish` native gRPC cannot traverse this sandbox's
// proxy (InvalidContentType), and `--dump-bytecode-as-base64` aborts in
// this environment, so bytecode is read from the build output directly.
// Then: set_charity(placeholder) + set_verifier + transfer VerifierCap
// to the verifier address. Idempotent if evidence already has deployment.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Transaction } from '@mysten/sui/transactions';
import {
  ROOT, makeClient, loadOrCreateKeys, keypairFor, execTx, createdObjects,
  changedObjects, saveEvidence, loadEvidence, explorerTx, explorerObject,
} from './common.js';

const client = makeClient();
const keys = loadOrCreateKeys();
const deployer = keypairFor(keys, 'deployer');
const prev = loadEvidence().deployment ?? {};

let { packageId, configId, verifierCapId, adminCapId, upgradeCapId, publishDigest } = prev;

if (!packageId) {
  const mvPath = join(ROOT, 'move', 'build', 'kanji', 'bytecode_modules', 'pledge.mv');
  const moduleB64 = readFileSync(mvPath).toString('base64');
  const tx = new Transaction();
  const [upgradeCap] = tx.publish({
    modules: [moduleB64],
    dependencies: ['0x1', '0x2'],
  });
  tx.transferObjects([upgradeCap], keys.deployer.address);
  const txr = await execTx(client, deployer, tx, 'publish kanji package');
  publishDigest = txr.digest;
  packageId = changedObjects(txr).find((o: any) => o.outputState === 'PackageWrite')?.objectId;
  const created = createdObjects(txr);
  console.log('created', created);
  const byType = (suffix: string) =>
    created.find((c) => String(c.type).endsWith(suffix))?.objectId;
  configId = byType('::pledge::Config');
  verifierCapId = byType('::pledge::VerifierCap');
  adminCapId = byType('::pledge::AdminCap');
  upgradeCapId = created.find((c) => String(c.type).includes('::package::UpgradeCap'))?.objectId;
  if (!packageId || !configId || !verifierCapId || !adminCapId) {
    throw new Error(`publish parse failed: ${JSON.stringify({ packageId, configId, verifierCapId, adminCapId })}`);
  }
}
console.log({ packageId, configId, verifierCapId, adminCapId, upgradeCapId, publishDigest });

const setupTxs: any[] = prev.setupTxs ?? [];
if (!prev.setupDone) {
  const tx = new Transaction();
  tx.moveCall({
    target: `${packageId}::pledge::set_charity`,
    arguments: [tx.object(adminCapId), tx.object(configId), tx.pure.address(keys.charityPlaceholder.address)],
  });
  tx.moveCall({
    target: `${packageId}::pledge::set_verifier`,
    arguments: [tx.object(adminCapId), tx.object(configId), tx.pure.address(keys.verifier.address)],
  });
  tx.transferObjects([tx.object(verifierCapId)], keys.verifier.address);
  const txr = await execTx(client, deployer, tx, 'set_charity+set_verifier+transfer VerifierCap');
  setupTxs.push({
    label: 'set_charity(placeholder)+set_verifier+transfer VerifierCap to verifier',
    digest: txr.digest, explorer: explorerTx(txr.digest),
  });
}

saveEvidence({
  deployment: {
    packageId,
    packageExplorer: explorerObject(packageId),
    configId,
    verifierCapId,
    adminCapId,
    upgradeCapId: upgradeCapId ?? null,
    publishDigest,
    publishExplorer: explorerTx(publishDigest),
    publishMethod: 'TS SDK tx.publish of sui move build bytecode (pledge.mv), dependencies [0x1, 0x2]',
    charityPlaceholder: keys.charityPlaceholder.address,
    verifier: keys.verifier.address,
    setupTxs,
    setupDone: true,
    at: new Date().toISOString(),
  },
});
console.log('deployment evidence saved');

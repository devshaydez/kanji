// Deploy Kanji package v3 (v2 pledge rules plus kanji::material
// uploaded-material access rule and Seal policy) to testnet. Same method as 04-deploy:
// TS SDK publish of sui move build bytecode. VerifierCap and
// ReviewerCap both go to the verifier address (server operator holds
// both on testnet, documented). Old v2 deployment stays in evidence as
// superseded. Idempotent once deploymentV3 exists.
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
const ev = loadEvidence();
const prev = ev.deploymentV3 ?? {};

let { packageId, configId, verifierCapId, reviewerCapId, adminCapId, upgradeCapId, publishDigest } = prev;

if (!packageId) {
  const mvDir = join(ROOT, '..', 'move', 'build', 'kanji', 'bytecode_modules');
  const modules = ['pledge.mv', 'material.mv'].map((f) => readFileSync(join(mvDir, f)).toString('base64'));
  const tx = new Transaction();
  const [upgradeCap] = tx.publish({
    modules,
    dependencies: ['0x1', '0x2'],
  });
  tx.transferObjects([upgradeCap], keys.deployer.address);
  const txr = await execTx(client, deployer, tx, 'publish kanji package v3');
  publishDigest = txr.digest;
  packageId = changedObjects(txr).find((o: any) => o.outputState === 'PackageWrite')?.objectId;
  const created = createdObjects(txr);
  console.log('created', created);
  const byType = (suffix: string) =>
    created.find((c) => String(c.type).endsWith(suffix))?.objectId;
  configId = byType('::pledge::Config');
  verifierCapId = byType('::pledge::VerifierCap');
  reviewerCapId = byType('::pledge::ReviewerCap');
  adminCapId = byType('::pledge::AdminCap');
  upgradeCapId = created.find((c) => String(c.type).includes('::package::UpgradeCap'))?.objectId;
  if (!packageId || !configId || !verifierCapId || !reviewerCapId || !adminCapId) {
    throw new Error(`publish parse failed: ${JSON.stringify({ packageId, configId, verifierCapId, reviewerCapId, adminCapId })}`);
  }
}
console.log({ packageId, configId, verifierCapId, reviewerCapId, adminCapId, upgradeCapId, publishDigest });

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
  tx.transferObjects([tx.object(verifierCapId), tx.object(reviewerCapId)], keys.verifier.address);
  const txr = await execTx(client, deployer, tx, 'v3 set_charity+set_verifier+transfer caps');
  setupTxs.push({
    label: 'set_charity(placeholder)+set_verifier+transfer VerifierCap and ReviewerCap to verifier (server operator)',
    digest: txr.digest, explorer: explorerTx(txr.digest),
  });
}

saveEvidence({
  deploymentV2: { ...ev.deploymentV2, supersededBy: packageId, supersededNote: 'v2 package superseded by v3 group-uploads deployment; v2 pledges remain readable on testnet.' },
  deploymentV3: {
    packageId,
    packageExplorer: explorerObject(packageId),
    configId,
    verifierCapId,
    reviewerCapId,
    adminCapId,
    upgradeCapId: upgradeCapId ?? null,
    publishDigest,
    publishExplorer: explorerTx(publishDigest),
    publishMethod: 'TS SDK tx.publish of sui move build bytecode (pledge.mv + material.mv), dependencies [0x1, 0x2]',
    charityPlaceholder: keys.charityPlaceholder.address,
    verifier: keys.verifier.address,
    reviewer: keys.verifier.address,
    reviewerNote: 'ReviewerCap held by the server operator (verifier address) on testnet.',
    graceMs: 172_800_000,
    setupTxs,
    setupDone: true,
    at: new Date().toISOString(),
  },
});
console.log('deploymentV3 evidence saved');

// Align package v3 operator with the live server keys: the Vercel
// verifier key (sender of material uploads) must be the config
// verifier and hold VerifierCap/ReviewerCap, or Seal material
// approval and record_pass cannot run from the server.
import { Transaction } from '@mysten/sui/transactions';
import { makeClient, loadOrCreateKeys, keypairFor, execTx, loadEvidence, saveEvidence, explorerTx } from './common.js';
const client = makeClient(); const keys = loadOrCreateKeys(); const ev = loadEvidence();
const d = ev.deploymentV3;
const serverVerifier = '0x2abbac7e8be68232d553a971522c23b0444c6a1448f3c5d5dc988cbf81f9ea5f';
let tx = new Transaction();
tx.moveCall({ target: `${d.packageId}::pledge::set_verifier`, arguments: [tx.object(d.adminCapId), tx.object(d.configId), tx.pure.address(serverVerifier)] });
const r1 = await execTx(client, keypairFor(keys, 'deployer'), tx, 'v3 set_verifier to server key');
tx = new Transaction();
tx.transferObjects([tx.object(d.verifierCapId), tx.object(d.reviewerCapId)], serverVerifier);
const r2 = await execTx(client, keypairFor(keys, 'verifier'), tx, 'v3 transfer caps to server key');
saveEvidence({ deploymentV3: { ...d, verifier: serverVerifier, reviewer: serverVerifier,
  operatorAlignTxs: [r1.digest, r2.digest],
  operatorAlignNote: 'Config verifier and caps aligned to the live server verifier key; local chain keys differ from server keys.' } });
console.log('aligned', explorerTx(r1.digest), explorerTx(r2.digest));

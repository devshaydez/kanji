// Repoint the on-chain Config charity to the real Lofi Foundation Sui
// address (corroborated from the foundation's public posts,
// lofifoundation.com). Testnet: settled shares are fake test money, so
// no real value reaches the foundation in this demo; on mainnet the
// same routing would send real funds to this address.
// Run with the v3 deployer keys: KANJI_KEYS_FILE=repo/.secrets/keys.json
import { Transaction } from '@mysten/sui/transactions';
import {
  makeClient, loadOrCreateKeys, keypairFor, execTx,
  saveEvidence, loadEvidence, explorerTx,
} from './common.js';

const LOFI_FOUNDATION = '0xb1a99b2135e594ed62506352a79362a146dda11398cacb187cb42533b66ce69c';
const client = makeClient();
const keys = loadOrCreateKeys();
const deployer = keypairFor(keys, 'deployer');
const ev = loadEvidence();
const { packageId, configId, adminCapId } = ev.deploymentV3;

const before: any = await client.getObject({ objectId: configId, include: { json: true } });
console.log('charity before', before.object?.json?.charity);

const tx = new Transaction();
tx.moveCall({
  target: `${packageId}::pledge::set_charity`,
  arguments: [tx.object(adminCapId), tx.object(configId), tx.pure.address(LOFI_FOUNDATION)],
});
const txr = await execTx(client, deployer, tx, 'set_charity(real Lofi Foundation address)');

const after: any = await client.getObject({ objectId: configId, include: { json: true } });
const charityAfter = after.object?.json?.charity;
console.log('charity after', charityAfter);
if (charityAfter !== LOFI_FOUNDATION) throw new Error(`config charity is ${charityAfter}, expected ${LOFI_FOUNDATION}`);

saveEvidence({
  charity: {
    address: LOFI_FOUNDATION,
    name: 'Lofi Foundation',
    source: 'Corroborated from Talk2Yeti verified foundation address and public posts (send SUI or USDC to this Sui wallet), lofifoundation.com.',
    setCharityDigest: txr.digest,
    setCharityExplorer: explorerTx(txr.digest),
    previousPlaceholder: before.object?.json?.charity ?? null,
    note: 'Testnet only: settled shares are fake test money and no real value reaches the foundation in this demo. On mainnet this routing would send real funds to this address.',
    at: new Date().toISOString(),
  },
});
console.log('evidence saved', txr.digest);

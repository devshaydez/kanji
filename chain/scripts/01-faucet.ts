// Spike 1: create deployer/verifier/reader/charity-placeholder keypairs
// (secrets outside chain-work) and fund deployer + reader + verifier from
// the testnet PoW faucet (requestSuiFromFaucetV3). Charity placeholder is
// deliberately NOT funded and is NOT Lofi's address.
import { requestSuiFromFaucetV3, getFaucetHost } from '@mysten/sui/faucet';
import {
  makeClient, loadOrCreateKeys, balanceOf, saveEvidence, loadEvidence, explorerTx,
} from './common.js';

const client = makeClient();
const keys = loadOrCreateKeys();
const host = getFaucetHost('testnet');
console.log('faucet host', host);
for (const [role, v] of Object.entries(keys)) console.log(role, v.address);

async function fund(role: 'deployer' | 'reader' | 'verifier', targetMist: bigint) {
  const address = keys[role].address;
  const results: any[] = loadEvidence()?.faucet?.[role]?.requests ?? [];
  let bal = await balanceOf(client, address);
  console.log(role, 'balance before', bal.toString());
  let attempts = 0;
  while (bal < targetMist && attempts < 4) {
    attempts++;
    try {
      const r = await requestSuiFromFaucetV3({ host, recipient: address });
      console.log(role, 'faucet ok', r);
      results.push({ ...r, explorer: explorerTx(r.digest), at: new Date().toISOString() });
      await client.waitForTransaction({ digest: r.digest });
    } catch (e: any) {
      console.log(role, 'faucet error', e?.status, e?.code, e?.message, e?.digest ?? '');
      results.push({
        error: String(e?.message ?? e), status: e?.status, code: e?.code,
        digest: e?.digest, at: new Date().toISOString(),
      });
      if (e?.digest) {
        try { await client.waitForTransaction({ digest: e.digest }); } catch {}
      }
      await new Promise((r) => setTimeout(r, 5000));
    }
    bal = await balanceOf(client, address);
    console.log(role, 'balance now', bal.toString());
  }
  return { address, balanceMist: bal.toString(), requests: results };
}

const faucet: Record<string, any> = { ...(loadEvidence().faucet ?? {}) };
// Deployer needs publish + swaps + scenarios gas: aim ~2 SUI if faucet allows.
faucet.deployer = await fund('deployer', 1_500_000_000n);
faucet.reader = await fund('reader', 500_000_000n);
faucet.verifier = await fund('verifier', 500_000_000n);

saveEvidence({
  network: 'testnet',
  grpcBaseUrl: 'https://fullnode.testnet.sui.io:443',
  addresses: {
    deployer: keys.deployer.address,
    verifier: keys.verifier.address,
    reader: keys.reader.address,
    charityPlaceholder: keys.charityPlaceholder.address,
    charityNote:
      'PLACEHOLDER generated for testnet evidence only. NOT the Lofi Foundation address. Set the real address via set_charity before any real use.',
  },
  faucet,
});
console.log('evidence saved');

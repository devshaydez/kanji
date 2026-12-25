// Spike 4: Seal testnet encrypt/decrypt round trip against deployed
// kanji::pledge::seal_approve_transcript.
// Identity = pledge object ID raw bytes (hex without 0x).
// Servers: Mysten testnet committee (aggregator) + 2 independent Open
// servers, threshold 2. No tx hash exists for decrypt (key servers
// dry-run the seal_approve PTB); that is expected, not a gap.
import { SealClient, SessionKey } from '@mysten/seal';
import { Transaction } from '@mysten/sui/transactions';
import { fromHex } from '@mysten/sui/utils';
import {
  makeClient, loadOrCreateKeys, keypairFor, saveEvidence, loadEvidence,
} from './common.js';

const client = makeClient();
const keys = loadOrCreateKeys();
const ev = loadEvidence();
const { packageId, configId } = ev.deployment ?? {};
const pledgeId: string = ev.scenarios?.pledge3 ?? ev.scenarios?.pledge1;
const coinTypeT: string = ev.scenarios?.coinTypeT;
if (!packageId || !pledgeId) throw new Error('need deployment + a pledge id in evidence.json');

const SERVER_CONFIGS = [
  {
    objectId: '0xb012378c9f3799fb5b1a7083da74a4069e3c3f1c93de0b27212a5799ce1e1e98',
    aggregatorUrl: 'https://seal-aggregator-testnet.mystenlabs.com',
    weight: 1,
  },
  { objectId: '0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75', weight: 1 },
  { objectId: '0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8', weight: 1 },
];
const seal = new SealClient({
  suiClient: client as any,
  serverConfigs: SERVER_CONFIGS,
  timeout: 90_000,
});

const idHex = pledgeId.startsWith('0x') ? pledgeId.slice(2) : pledgeId;
const plaintext = new TextEncoder().encode(
  'Kanji AI check-in transcript (test): reader discussed chapter 1; score pass.',
);
const { encryptedObject } = await seal.encrypt({
  threshold: 2,
  packageId,
  id: idHex,
  data: plaintext,
});
console.log('encrypted bytes', encryptedObject.length, 'id', idHex);

async function approveTxBytes(sender: string): Promise<Uint8Array> {
  const tx = new Transaction();
  tx.setSender(sender);
  tx.moveCall({
    target: `${packageId}::pledge::seal_approve_transcript`,
    typeArguments: [coinTypeT],
    arguments: [
      tx.pure.vector('u8', [...fromHex(idHex)]),
      tx.object(configId),
      tx.object(pledgeId),
    ],
  });
  // Key servers dry-run these bytes; only transaction kind is needed.
  return tx.build({ client: client as any, onlyTransactionKind: true });
}

async function tryDecrypt(role: 'reader' | 'verifier' | 'deployer') {
  // Fresh client per attempt: SealClient caches derived keys, so reusing
  // one instance would let a wrong signer decrypt from cache.
  const seal = new SealClient({
    suiClient: client as any,
    serverConfigs: SERVER_CONFIGS,
    timeout: 90_000,
  });
  const kp = keypairFor(keys, role);
  const sessionKey = await SessionKey.create({
    address: keys[role].address,
    packageId,
    ttlMin: 10,
    signer: kp as any,
    suiClient: client as any,
  });
  const txBytes = await approveTxBytes(keys[role].address);
  const out = await seal.decrypt({ data: encryptedObject, sessionKey, txBytes });
  return new TextDecoder().decode(out);
}

const result: any = {
  packageId, configId, pledgeId, coinTypeT,
  identityFormat: 'Seal id = pledge object ID raw 32 bytes, hex without 0x (pledgeId.slice(2)); Seal prefixes packageId internally',
  identityHex: idHex,
  threshold: 2,
  serverConfigs: SERVER_CONFIGS,
  plaintext: new TextDecoder().decode(plaintext),
  encryptedBytesLength: encryptedObject.length,
  note: 'No transaction hash exists for Seal decrypt: key servers dry-run the seal_approve_transcript PTB and return key shares off-chain.',
  at: new Date().toISOString(),
};

const readerOut = await tryDecrypt('reader');
result.readerDecrypt = readerOut;
result.readerDecryptMatches = readerOut === result.plaintext;
console.log('reader decrypt matches', result.readerDecryptMatches);

try {
  const verifierOut = await tryDecrypt('verifier');
  result.verifierDecryptMatches = verifierOut === result.plaintext;
  console.log('verifier decrypt matches', result.verifierDecryptMatches);
} catch (e: any) {
  result.verifierDecryptError = String(e?.message ?? e);
  console.log('verifier decrypt error', result.verifierDecryptError);
}

// Wrong signer: deployer is neither reader nor Config.verifier -> must fail.
try {
  const wrong = await tryDecrypt('deployer');
  result.wrongSignerDecrypt = wrong;
  result.wrongSignerFailed = false;
  console.log('WRONG SIGNER DECRYPTED (bad):', wrong);
} catch (e: any) {
  result.wrongSignerFailed = true;
  result.wrongSignerError = String(e?.message ?? e).slice(0, 500);
  console.log('wrong signer failed as expected:', result.wrongSignerError);
}

saveEvidence({ seal: result });
console.log('seal evidence saved');
if (!result.readerDecryptMatches) process.exitCode = 2;

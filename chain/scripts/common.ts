// Shared helpers for Kanji chain spikes/scenarios.
// Keys live OUTSIDE chain-work in ../.secrets/keys.json (chmod 600),
// or point KANJI_KEYS_FILE at another path. Never commit that file.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { decodeSuiPrivateKey } from '@mysten/sui/cryptography';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, '..');
export const KEYS_FILE =
  process.env.KANJI_KEYS_FILE ?? join(ROOT, '..', '.secrets', 'keys.json');
export const EVIDENCE_FILE = join(ROOT, 'evidence.json');
export const TESTNET_GRPC = 'https://fullnode.testnet.sui.io:443';
export const CLOCK_ID = '0x6';
export const SUI_TYPE = '0x2::sui::SUI';

export function makeClient(): SuiGrpcClient {
  return new SuiGrpcClient({ network: 'testnet', baseUrl: TESTNET_GRPC });
}

export type Role = 'deployer' | 'verifier' | 'reader' | 'charityPlaceholder';
export type KeysFile = Record<Role, { address: string; secretKey: string }>;

export function loadOrCreateKeys(): KeysFile {
  if (existsSync(KEYS_FILE)) {
    return JSON.parse(readFileSync(KEYS_FILE, 'utf8')) as KeysFile;
  }
  const roles: Role[] = ['deployer', 'verifier', 'reader', 'charityPlaceholder'];
  const out = {} as KeysFile;
  for (const role of roles) {
    const kp = new Ed25519Keypair();
    out[role] = { address: kp.toSuiAddress(), secretKey: kp.getSecretKey() };
  }
  mkdirSync(dirname(KEYS_FILE), { recursive: true });
  writeFileSync(KEYS_FILE, JSON.stringify(out, null, 2), { mode: 0o600 });
  return out;
}

export function keypairFor(keys: KeysFile, role: Role): Ed25519Keypair {
  const { secretKey } = decodeSuiPrivateKey(keys[role].secretKey);
  return Ed25519Keypair.fromSecretKey(secretKey);
}

export function loadEvidence(): Record<string, any> {
  if (existsSync(EVIDENCE_FILE)) {
    return JSON.parse(readFileSync(EVIDENCE_FILE, 'utf8'));
  }
  return {};
}

export function saveEvidence(patch: Record<string, any>): Record<string, any> {
  const ev = { ...loadEvidence(), ...patch };
  writeFileSync(EVIDENCE_FILE, JSON.stringify(ev, null, 2) + '\n');
  return ev;
}

export const explorerTx = (digest: string) =>
  `https://suiscan.xyz/testnet/tx/${digest}`;
export const explorerObject = (id: string) =>
  `https://suiscan.xyz/testnet/object/${id}`;

export async function balanceOf(
  client: SuiGrpcClient,
  owner: string,
  coinType: string = SUI_TYPE,
): Promise<bigint> {
  const res: any = await client.getBalance({ owner, coinType });
  // gRPC shape: { balance: { balance: string, ... } } (tolerate variants)
  const raw = res?.balance?.balance ?? res?.balance?.totalBalance ?? res?.totalBalance ?? '0';
  return BigInt(raw);
}

/** Sign, execute, wait; throw with effects status on failure. Returns result. */
export async function execTx(
  client: SuiGrpcClient,
  signer: Ed25519Keypair,
  tx: any,
  label: string,
): Promise<any> {
  const res: any = await client.signAndExecuteTransaction({
    signer,
    transaction: tx,
    include: { effects: true, objectTypes: true, events: true, balanceChanges: true },
  });
  const txr = res?.Transaction ?? res?.FailedTransaction;
  const digest: string = txr?.digest;
  if (digest) {
    await client.waitForTransaction({ digest });
  }
  const ok = txr?.status?.success === true;
  console.log(
    `[${label}] digest=${digest} success=${ok} ${digest ? explorerTx(digest) : ''}`,
  );
  if (!ok) {
    throw new Error(
      `${label} failed on-chain: ${JSON.stringify(txr?.status, (_k, v) =>
        typeof v === 'bigint' ? v.toString() : v,
      )} digest=${digest}`,
    );
  }
  return txr;
}

export function changedObjects(txr: any): any[] {
  return txr?.effects?.changedObjects ?? [];
}

/** Newly created objects (input did not exist, output written), with types. */
export function createdObjects(txr: any): { objectId: string; type?: string; owner?: any }[] {
  const types: Record<string, string> = txr?.objectTypes ?? {};
  return changedObjects(txr)
    .filter((o: any) => o.inputState === 'DoesNotExist' && o.outputState !== 'DoesNotExist')
    .map((o: any) => ({
      objectId: o.objectId,
      type: types[o.objectId],
      owner: o.outputOwner,
    }));
}

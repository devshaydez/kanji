// Refill the operator claim pool from the public testnet faucet.
// The pool (demo account) pays instant claim top-ups in seconds; the
// faucet drips about 1 SUI per proof-of-work request, so refills run
// ahead of demand on a schedule, never in the reader's claim path.
import { requestSuiFromFaucetV3, getFaucetHost } from '@mysten/sui/faucet';
import { makeClient, balanceOf } from './common.js';

const POOL = process.env.DEMO_POOL_ADDRESS
  ?? '0x73f2677da0db9e33b0cb78f0001be5bd992960559fccac5f520d119ebb2f162e';
const TARGET = 200_000_000_000n;
const client = makeClient();
let balance = await balanceOf(client, POOL);
console.log('pool balance', balance.toString());
let attempts = 0;
while (balance < TARGET && attempts < 15) {
  attempts++;
  try {
    const r = await requestSuiFromFaucetV3({ host: getFaucetHost('testnet'), recipient: POOL });
    console.log('faucet ok', r.digest);
    await client.waitForTransaction({ digest: r.digest });
  } catch (e: any) {
    console.log('faucet error', e?.message ?? e);
  }
  balance = await balanceOf(client, POOL);
  console.log('pool balance', balance.toString());
}
console.log('pool final', balance.toString(), 'attempts', attempts);

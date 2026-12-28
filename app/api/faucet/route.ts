import { after } from "next/server";
import { Transaction } from "@mysten/sui/transactions";
import { json, err, body, rateLimit, clientKey } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { demoAddress, getBalances, keypairFromEnv, signAndExecute, explorerTx } from "@/lib/chain";
/**
 * Test money claim. Funds only the signed-in reader's own address (or
 * the server demo account for a demo user), never an arbitrary address
 * supplied in the request, limited per account and per connection.
 *
 * Instant route first: the operator pool (demo account, pre-funded
 * from the public faucet) transfers the top-up directly, which lands
 * in seconds. The public faucet drips about 1 SUI per proof-of-work
 * request and can take minutes, so it is only the fallback when the
 * pool runs low, with a plain timeout instead of hanging. After an
 * instant claim, a background refill drips back into the pool.
 *
 * Each claim adds about 10.5 test SUI on top of the current balance:
 * a $5 pledge needs about 9.3 SUI for the swap at the seeded 0.55
 * rate plus 0.5 SUI for the pool fee. That $5 is a floor per claim,
 * not a ceiling on the wallet: claim again and it adds again. Only
 * the rate limit below guards against abuse.
 */
const CLAIM_MIST = 10_500_000_000n;
const POOL_RESERVE_MIST = 2_000_000_000n;
const FAUCET_FALLBACK_MS = 50_000;

async function balanceMist(address: string) {
  try { return BigInt((await getBalances(address)).sui); } catch { return 0n; }
}

function refillPoolInBackground(poolAddress: string) {
  after(async () => {
    try {
      const { getFaucetHost, requestSuiFromFaucetV3 } = await import("@mysten/sui/faucet");
      for (let i = 0; i < 3; i++) {
        await requestSuiFromFaucetV3({ host: getFaucetHost("testnet"), recipient: poolAddress });
      }
    } catch { /* pool refills on the next claim or cron; never blocks the reader */ }
  });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited =
    rateLimit("faucet-user", user.id, 12, 3600_000) ||
    rateLimit("faucet-ip", clientKey(req), 12, 3600_000);
  if (limited) return limited;
  const b = await body(req);
  const own = user.demo ? demoAddress() || user.address || "" : user.address || "";
  if (typeof b.address === "string" && b.address && b.address.toLowerCase() !== own.toLowerCase())
    return err("Test money can only be sent to your own account address.", 403);
  const address = own;
  if (!/^0x[0-9a-fA-F]{64}$/.test(address)) return err("No valid testnet address to fund. Sign in with Google or configure the demo account.");

  let balance = await balanceMist(address);
  const startBalance = balance;
  const sui = (mist: bigint) => (Number(mist) / 1e9).toFixed(2);
  const needed = CLAIM_MIST;
  const target = startBalance + CLAIM_MIST;

  // Instant operator transfer when the pool can cover it.
  const pool = keypairFromEnv("DEMO_ACCOUNT_SECRET_KEY");
  if (pool && pool.toSuiAddress().toLowerCase() !== address.toLowerCase()) {
    const poolBalance = await balanceMist(pool.toSuiAddress());
    // Full claim when the pool covers it, otherwise whatever is above
    // the reserve right now, instantly, rather than a slow faucet wait.
    const sendable = poolBalance > POOL_RESERVE_MIST
      ? (poolBalance - POOL_RESERVE_MIST < needed ? poolBalance - POOL_RESERVE_MIST : needed)
      : 0n;
    if (sendable > 0n) {
      try {
        const tx = new Transaction();
        const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(sendable)]);
        tx.transferObjects([coin], address);
        const sent = await signAndExecute(tx, pool);
        balance = await balanceMist(address);
        refillPoolInBackground(pool.toSuiAddress());
        return json({
          ok: true, address, attempts: 1, instant: true,
          balanceMist: balance.toString(), digest: sent.digest, explorer: explorerTx(sent.digest),
          partial: sendable < needed,
          note: sendable < needed
            ? `Test funds claimed: added about ${sui(balance - startBalance)} test SUI. You now have ${sui(balance)} test SUI. The pool is refilling, claim again in a minute to add more. Test money is fake.`
            : `Test funds claimed: added about ${sui(balance - startBalance)} test SUI. You now have ${sui(balance)} test SUI. Claim again any time to add more. Test money is fake and has no real value.`,
        });
      } catch { /* fall through to the public faucet */ }
    }
  }

  // Fallback: public faucet, bounded so the reader is never left hanging.
  const { getFaucetHost, requestSuiFromFaucetV3 } = await import("@mysten/sui/faucet");
  const started = Date.now();
  let attempts = 0;
  let lastError = "";
  while (balance < target && Date.now() - started < FAUCET_FALLBACK_MS) {
    attempts++;
    try {
      await Promise.race([
        requestSuiFromFaucetV3({ host: getFaucetHost("testnet"), recipient: address }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("faucet timed out")), FAUCET_FALLBACK_MS - (Date.now() - started))),
      ]);
    } catch (e) {
      lastError = e instanceof Error ? e.message : "unknown";
      break;
    }
    balance = await balanceMist(address);
  }
  balance = await balanceMist(address);
  if (balance >= target) {
    return json({
      ok: true, address, attempts, balanceMist: balance.toString(),
      note: `Test funds claimed: added about ${sui(balance - startBalance)} test SUI. You now have ${sui(balance)} test SUI. Claim again any time to add more. Test money is fake and has no real value.`,
    });
  }
  if (balance > startBalance) {
    return json({
      ok: true, address, attempts, balanceMist: balance.toString(), partial: true,
      note: `You have ${sui(balance)} test SUI so far. The test money pool is refilling, so tap Claim test funds again in a minute to add more. Test money is fake.`,
    });
  }
  return err(`Claiming did not work just now (${lastError || "faucet unavailable"}). Try again in a minute. No money was taken.`, 502);
}

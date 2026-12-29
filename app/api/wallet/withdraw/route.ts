import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { buildWithdrawTx, getBalances, suiClient } from "@/lib/chain";
import { parseWithdraw, formatWithdrawAmount } from "@/lib/withdraw";
export const dynamic = "force-dynamic";

/** Prepare a withdraw of free balance. Signed-in reader signs it; locked pledge shares are not in the wallet balance and cannot be withdrawn. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  if (user.demo) return err("Demo uses a shared test account, so it cannot withdraw. Sign in with Google to withdraw your own test funds.", 403);
  if (!user.address) return err("No testnet address on this account yet. Sign in with Google to get one.", 409);
  const limited = rateLimit("withdraw", user.id, 20, 3600_000);
  if (limited) return err("Too many withdraw attempts this hour. Try again later.", 429);
  let parsed;
  try { parsed = parseWithdraw(await body(req)); } catch (e) { return err(e instanceof Error ? e.message : "Check the amount and address."); }
  if (parsed.to === user.address.toLowerCase()) return err("That is your own Kanji wallet address. Enter a different Sui address.");
  try {
    const balances = await getBalances(user.address);
    const available = BigInt(parsed.coin === "sui" ? balances.sui : balances.dbusdc);
    if (parsed.amountRaw > available) return err(`You have ${formatWithdrawAmount(parsed.coin, available)} free to withdraw. Locked pledge shares stay locked until they are earned back or settled.`, 409);
    const tx = buildWithdrawTx({ sender: user.address, to: parsed.to, coin: parsed.coin, amountRaw: parsed.amountRaw });
    const kind = await tx.build({ client: suiClient() as never, onlyTransactionKind: true });
    return json({ txKindBytes: Buffer.from(kind).toString("base64"), coin: parsed.coin, amountRaw: parsed.amountRaw.toString(), amountLabel: formatWithdrawAmount(parsed.coin, parsed.amountRaw), to: parsed.to, note: "Test money is fake. This sends testnet funds only, never real money." });
  } catch { return err("Withdraw could not be prepared just now. No money was taken. Try again in a moment.", 502); }
}

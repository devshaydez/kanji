import { json, err, body } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState, uid } from "@/lib/store";
import { explorerTx, readTransaction } from "@/lib/chain";
import { parseWithdraw, formatWithdrawAmount } from "@/lib/withdraw";
export const dynamic = "force-dynamic";

/** Record a withdraw only after the chain shows it succeeded and paid the named address. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  if (user.demo) return err("Demo uses a shared test account, so it cannot withdraw. Sign in with Google to withdraw your own test funds.", 403);
  const b = await body(req);
  let parsed;
  try { parsed = parseWithdraw(b); } catch (e) { return err(e instanceof Error ? e.message : "Check the amount and address."); }
  const digest = String(b.digest ?? "");
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,64}$/.test(digest)) return err("That transaction could not be verified.");
  try {
    const raw = await readTransaction(digest) as unknown as Record<string, any>;
    const txr = raw.Transaction ?? raw.FailedTransaction ?? raw;
    if (txr?.status?.success !== true) return err("That withdraw did not succeed on testnet, so it was not recorded.", 409);
    const changes = txr.balanceChanges ?? txr.effects?.balanceChanges ?? [];
    const paid = Array.isArray(changes) && changes.some((c: any) => {
      const owner = String(c.owner?.AddressOwner ?? c.owner?.address ?? c.address ?? "").toLowerCase();
      const amount = BigInt(c.amount ?? c.balanceChange ?? "0");
      const type = String(c.coinType ?? c.type ?? "");
      return owner === parsed.to && amount === parsed.amountRaw && (parsed.coin === "sui" ? type.includes("::sui::SUI") : type.includes("::DBUSDC::DBUSDC"));
    });
    if (!paid) return err("That transaction does not show this withdraw, so it was not recorded.", 422);
    const state = await getState();
    const label = `Withdrawn ${formatWithdrawAmount(parsed.coin, parsed.amountRaw)} to ${parsed.to.slice(0, 10)}…${parsed.to.slice(-6)}`;
    if (!state.audit.some((a) => a.actor === user.id && a.action === "withdraw" && a.target === digest)) {
      state.audit.push({ id: uid(), actor: user.id, action: "withdraw", target: digest, note: label, at: new Date().toISOString() });
      await saveState();
    }
    return json({ ok: true, digest, explorer: explorerTx(digest), note: `${label}. Test money is fake.` });
  } catch { return err("That withdraw could not be verified just now. Check the transaction before trying again.", 502); }
}

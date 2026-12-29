import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState } from "@/lib/store";
import { getBalances, demoAddress, explorerTx, quoteSuiForDbusdc } from "@/lib/chain";
import { charityAddress, charityIsPlaceholder } from "@/lib/config";
import { walletValuation, type WalletValuation } from "@/lib/wallet-value";
export const dynamic = "force-dynamic";

/**
 * The reader's wallet view: their own testnet address, live test SUI
 * and DBUSDC balances, pledge totals and the transactions behind
 * their goals. Test money is fake and has no real value.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const goals = state.goals.filter((g) => g.userId === user.id);
  const address = user.demo ? demoAddress() || user.address || null : user.address || null;
  let balances: { suiMist: string; dbusdcRaw: string } | null = null;
  let valuation: WalletValuation | null = null;
  let balanceNote: string | null = null;
  if (address && /^0x[0-9a-fA-F]{64}$/.test(address)) {
    try {
      const [b, quote] = await Promise.all([
        getBalances(address),
        quoteSuiForDbusdc(address, 1).catch(() => null),
      ]);
      balances = { suiMist: b.sui, dbusdcRaw: b.dbusdc };
      valuation = walletValuation(b.sui, b.dbusdc, quote?.quoteOut ?? null);
      if (!valuation.suiQuoteRate && BigInt(b.sui) > 0n) {
        balanceNote = "The live pool quote could not be read just now, so test SUI is not counted in the total yet.";
      }
    } catch {
      balanceNote = "Balances could not be read from the test network just now. Try again in a moment.";
    }
  } else {
    balanceNote = "No testnet address on this account yet. Sign in with Google to get one.";
  }
  const lockedMicro = goals
    .filter((g) => g.status === "active")
    .reduce((sum, g) => sum + g.milestones.filter((m) => m.status === "open" || m.status === "pending-payout").reduce((s, m) => s + m.shareMicro, 0), 0);
  const returnedMicro = goals.reduce((s, g) => s + (g.returnedMicro || 0), 0);
  const charityMicro = goals.reduce((s, g) => s + (g.charityMicro || 0), 0);
  const transactions: { label: string; digest: string; explorer: string; at: string }[] = [];
  for (const g of goals) {
    const push = (label: string, digest?: string) => {
      if (digest) transactions.push({ label: `${label}: ${g.bookTitle}`, digest, explorer: explorerTx(digest), at: g.createdAt });
    };
    push("Pledge locked", g.onChain.digest);
    for (const m of g.milestones) push(`Share returned, camp ${m.index + 1}`, m.payoutDigest);
    push("Pledge cancelled, refund", g.onChain.cancelDigest);
    push("Settled, unpassed shares routed", g.onChain.settleDigest);
    push("Summit badge", g.onChain.badgeDigest);
  }
  for (const a of state.audit.filter((x) => x.actor === user.id && x.action === "withdraw")) transactions.push({ label: a.note, digest: a.target, explorer: explorerTx(a.target), at: a.at });
  transactions.sort((a, b) => b.at.localeCompare(a.at));
  return json({
    wallet: {
      address,
      demo: user.demo,
      balances,
      valuation,
      balanceNote,
      totals: { lockedMicro, returnedMicro, charityMicro },
      charity: { address: charityAddress(), isPlaceholder: charityIsPlaceholder(), name: "Lofi Foundation" },
      transactions,
      note: "Test money is fake. Free balance can be withdrawn to a Sui testnet address. It has no real value.",
    },
  });
}

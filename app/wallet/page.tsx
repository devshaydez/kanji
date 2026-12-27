"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import Guide from "@/components/Guide";
import MoneyMoves from "@/components/MoneyMoves";
import { api, errText, type WalletResponse } from "@/frontend/api";
import { useMe } from "@/frontend/session";
import { dollars } from "@/frontend/format";

type Wallet = WalletResponse["wallet"];

export default function WalletPage() {
  const me = useMe();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [error, setError] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [claimNote, setClaimNote] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    api.wallet().then((r) => { setWallet(r.wallet); setError(""); })
      .catch((e) => setError(errText(e, "Your wallet could not be loaded.")));
  }, []);
  useEffect(() => { if (me) load(); }, [me?.user.id, load]);

  const claim = async () => {
    setClaiming(true); setClaimNote("");
    try {
      await api.faucet();
      setClaimNote("Test funds claimed. They can take a few seconds to show in your balance.");
      setTimeout(load, 2500);
    } catch (e) {
      setClaimNote(errText(e, "Claiming did not work just now. Try again in a little while."));
    } finally { setClaiming(false); }
  };
  const copyAddress = async () => {
    if (!wallet?.address) return;
    try { await navigator.clipboard.writeText(wallet.address); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  };

  if (me === null) {
    return (
      <AppShell open>
        <h3>Wallet</h3>
        <Guide>Sign in and your wallet appears here, balance and all.</Guide>
        <p>Your wallet holds your test money, your locked pledges and every share that comes back. Test money is fake.</p>
        <div className="acts"><Link className="go" href="/signin">Sign in <i>→</i></Link></div>
        <MoneyMoves />
      </AppShell>
    );
  }
  const b = wallet?.balances;
  return (
    <AppShell open>
      <h3>Wallet</h3>
      <Guide>Your test money lives here. It is fake, so climb freely.</Guide>
      {error && <p role="alert">{error}</p>}
      {!wallet && !error && <p>Loading your wallet…</p>}
      {wallet && (<>
        <div className="stats walletstats">
          <div><b>{b ? `$${(Number(b.dbusdcRaw) / 1_000_000).toFixed(2)}` : "—"}</b><span>DBUSDC test dollars</span></div>
          <div><b>{b ? (Number(b.suiMist) / 1_000_000_000).toFixed(3) : "—"}</b><span>test SUI</span></div>
          <div><b>{dollars(wallet.totals.lockedMicro)}</b><span>locked in pledges</span></div>
          <div><b>{dollars(wallet.totals.returnedMicro)}</b><span>earned back</span></div>
          <div><b>{dollars(wallet.totals.charityMicro)}</b><span>routed to Lofi Foundation</span></div>
        </div>
        {wallet.balanceNote && <p>{wallet.balanceNote}</p>}
        <p>{wallet.note}</p>
        {wallet.address && (
          <div className="walletaddr">
            <span>{wallet.demo ? "Demo account address" : "Your wallet address"}</span>
            <code>{wallet.address}</code>
            <button onClick={copyAddress}>{copied ? "Copied" : "Copy address"}</button>
          </div>
        )}
        <div className="acts">
          <button className="go" onClick={claim} disabled={claiming}>{claiming ? "Claiming…" : "Claim test funds"} <i>↓</i></button>
        </div>
        {claimNote && <p role="status">{claimNote}</p>}
        <MoneyMoves charityIsPlaceholder={wallet.charity.isPlaceholder} />
        <h4>Transactions</h4>
        {wallet.transactions.length === 0
          ? <p>No transactions yet. Lock a pledge and it shows up here.</p>
          : <ul className="wallettx">{wallet.transactions.map((t) => (
              <li key={t.digest}><span>{t.label}</span><a href={t.explorer} target="_blank" rel="noreferrer">See transaction</a></li>
            ))}</ul>}
      </>)}
    </AppShell>
  );
}

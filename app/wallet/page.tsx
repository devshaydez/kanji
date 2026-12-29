"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import Guide from "@/components/Guide";
import MoneyMoves from "@/components/MoneyMoves";
import { api, errText, type WalletResponse } from "@/frontend/api";
import { useMe } from "@/frontend/session";
import { dollars } from "@/frontend/format";
import { sponsorSignExecute } from "@/frontend/enoki";

type Wallet = WalletResponse["wallet"];

export default function WalletPage() {
  const me = useMe();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [error, setError] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [claimNote, setClaimNote] = useState("");
  const [copied, setCopied] = useState(false);
  const [coin, setCoin] = useState<"sui" | "dbusdc">("sui");
  const [amount, setAmount] = useState("");
  const [to, setTo] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawNote, setWithdrawNote] = useState("");
  const [withdrawExplorer, setWithdrawExplorer] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api.wallet();
      setWallet(r.wallet);
      setError("");
    } catch (e) {
      setError(errText(e, "Your wallet could not be loaded."));
    }
  }, []);
  useEffect(() => { if (me) load(); }, [me?.user.id, load]);

  const claim = async () => {
    setClaiming(true);
    setClaimNote("Claiming test funds: adding about 10.5 test SUI, about $5 worth, on top of your balance.");
    try {
      const r = await api.faucet();
      setClaimNote(String(r.note ?? "Test funds claimed."));
      await load();
      window.dispatchEvent(new Event("kanji:wallet-changed"));
    } catch (e) {
      setClaimNote(errText(e, "Claiming did not work just now. Try again in a minute."));
    } finally { setClaiming(false); }
  };
  const withdraw = async () => {
    setWithdrawing(true); setWithdrawExplorer("");
    setWithdrawNote(wallet?.demo ? "Demo uses a shared test account, so it cannot withdraw. Sign in with Google to withdraw your own test funds." : "Preparing withdraw. A Google popup may appear to sign it. Test money is fake.");
    try {
      const prepared = await api.prepareWithdraw({ coin, amount, to });
      const signed = await sponsorSignExecute(prepared.txKindBytes);
      const confirmed = await api.confirmWithdraw({ coin, amount, to, digest: signed.digest });
      setWithdrawNote(confirmed.note); setWithdrawExplorer(confirmed.explorer);
      setAmount(""); await load(); window.dispatchEvent(new Event("kanji:wallet-changed"));
    } catch (e) { setWithdrawNote(errText(e, "Withdraw did not go through. No money was taken.")); }
    finally { setWithdrawing(false); }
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
  const v = wallet?.valuation;
  const shortAddress = wallet?.address
    ? `${wallet.address.slice(0, 10)}…${wallet.address.slice(-8)}`
    : "";
  return (
    <AppShell open>
      <h3>Wallet</h3>
      <Guide>Your test money lives here. It is fake, so climb freely.</Guide>
      {error && <p role="alert">{error}</p>}
      {!wallet && !error && <p>Loading your wallet…</p>}
      {wallet && (<>
        <section className="wallethero" aria-label="Balance">
          <span className="walletlabel">Total test dollars</span>
          <b className="walletbig">{v ? dollars(v.totalTestDollarsMicro) : "—"}</b>
          <span className="walletsub">
            {b && v ? (
              <>
                {dollars(v.dbusdcReadyMicro)} DBUSDC ready
                <br />
                {(Number(b.suiMist) / 1_000_000_000).toFixed(2)} test SUI to swap
                {v.suiQuoteRate ? ` · about ${dollars(v.suiValueMicro)} at the live pool quote` : ""}
              </>
            ) : "Balance loading"}
            <br />Test money is fake, no real value
          </span>
          <div className="acts walletacts">
            <button className="go" onClick={claim} disabled={claiming}>
              {claiming ? "Claiming…" : "Claim test funds"} <i>↓</i>
            </button>
            <Link className="walletlink" href="/library">Pick a book <i>→</i></Link>
          </div>
          {claimNote && <p className="claimnote" role="status">{claimNote}</p>}
          {wallet.balanceNote && <p className="claimnote">{wallet.balanceNote}</p>}
        </section>

        <div className="stats walletstats">
          <div><b>{dollars(wallet.totals.lockedMicro)}</b><span>locked in pledges</span></div>
          <div><b>{dollars(wallet.totals.returnedMicro)}</b><span>earned back</span></div>
          <div><b>{dollars(wallet.totals.charityMicro)}</b><span>to Lofi Foundation</span></div>
        </div>

        {wallet.address && (
          <div className="walletaddr">
            <span>{wallet.demo ? "Demo account address" : "Your wallet address"}</span>
            <div className="walletaddrrow">
              <code title={wallet.address}>{shortAddress}</code>
              <button onClick={copyAddress}>{copied ? "Copied" : "Copy"}</button>
            </div>
          </div>
        )}

        <section className="withdrawbox" aria-label="Withdraw test funds">
          <h4>Withdraw test funds</h4>
          <p>Send free balance to any Sui testnet address. Locked pledge shares stay locked. Test money is fake.</p>
          <div className="chips" aria-label="Coin to withdraw">
            <button aria-pressed={coin === "sui"} onClick={() => setCoin("sui")}>test SUI{b ? ` · ${(Number(b.suiMist) / 1_000_000_000).toFixed(2)} free` : ""}</button>
            <button aria-pressed={coin === "dbusdc"} onClick={() => setCoin("dbusdc")}>DBUSDC{v ? ` · ${dollars(v.dbusdcReadyMicro)} free` : ""}</button>
          </div>
          <label>Amount<input inputMode="decimal" placeholder={coin === "sui" ? "e.g. 1.5" : "e.g. 2.50"} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label>Sui address<input placeholder="0x…" value={to} onChange={(e) => setTo(e.target.value)} autoComplete="off" spellCheck={false} /></label>
          <div className="acts"><button className="go" onClick={withdraw} disabled={withdrawing || !amount || !to}>{withdrawing ? "Withdrawing…" : "Withdraw"} <i>↑</i></button></div>
          {withdrawNote && <p className="claimnote" role="status">{withdrawNote}{withdrawExplorer && <> <a href={withdrawExplorer} target="_blank" rel="noreferrer">See transaction</a></>}</p>}
        </section>

        <MoneyMoves charityIsPlaceholder={wallet.charity.isPlaceholder} />

        <h4 className="wallettxhead">Transactions</h4>
        {wallet.transactions.length === 0
          ? <p className="walletempty">No transactions yet. Lock a pledge and it shows up here.</p>
          : <ul className="wallettx">{wallet.transactions.map((t) => (
              <li key={t.digest}><span>{t.label}</span><a href={t.explorer} target="_blank" rel="noreferrer">See transaction</a></li>
            ))}</ul>}
      </>)}
    </AppShell>
  );
}

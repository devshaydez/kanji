"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/frontend/api";
import { useMe } from "@/frontend/session";

/** Wallet icon plus balance at the top of every app screen. */
export default function WalletPill() {
  const me = useMe();
  const [label, setLabel] = useState("Wallet");
  useEffect(() => {
    if (!me) { setLabel(me === null ? "Wallet · Sign in" : "Wallet"); return; }
    let live = true;
    api.wallet()
      .then((r) => {
        if (!live) return;
        const b = r.wallet.balances;
        if (b) setLabel(`$${(Number(b.dbusdcRaw) / 1_000_000).toFixed(2)}`);
        else setLabel("Wallet");
      })
      .catch(() => { if (live) setLabel("Wallet"); });
    return () => { live = false; };
  }, [me?.user.id, me === null]);
  return (
    <Link className="walletpill" href="/wallet" aria-label="Open your wallet">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
        <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
        <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
      </svg>
      <span>{label}</span>
    </Link>
  );
}

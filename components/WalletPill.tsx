"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/frontend/api";
import { dollars } from "@/frontend/format";
import { useMe } from "@/frontend/session";

/** Wallet icon plus total test dollar value at the top of every app screen. */
export default function WalletPill() {
  const me = useMe();
  const [label, setLabel] = useState("Wallet");
  const load = useCallback(() => {
    if (!me) { setLabel(me === null ? "Wallet · Sign in" : "Wallet"); return; }
    api.wallet()
      .then((r) => {
        const v = r.wallet.valuation;
        setLabel(v ? dollars(v.totalTestDollarsMicro) : "Wallet");
      })
      .catch(() => setLabel("Wallet"));
  }, [me?.user.id, me === null]);
  useEffect(() => {
    load();
    window.addEventListener("kanji:wallet-changed", load);
    return () => window.removeEventListener("kanji:wallet-changed", load);
  }, [load]);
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

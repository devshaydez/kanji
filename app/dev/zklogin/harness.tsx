"use client";

import { useEffect, useRef, useState } from "react";
import { registerEnokiWallets } from "@mysten/enoki";
import { SuiGrpcClient } from "@mysten/sui/grpc";

/* eslint-disable @typescript-eslint/no-explicit-any */

export default function Harness() {
  const [log, setLog] = useState<string[]>([]);
  const walletRef = useRef<any>(null);
  const accountRef = useRef<any>(null);
  const unregisterRef = useRef<(() => void) | null>(null);

  const say = (line: string) => setLog((l) => [...l, line]);

  useEffect(() => {
    const { wallets, unregister } = registerEnokiWallets({
      apiKey: process.env.NEXT_PUBLIC_ENOKI_PUBLIC_KEY!,
      client: new SuiGrpcClient({
        network: "testnet",
        baseUrl: "https://fullnode.testnet.sui.io:443",
      }) as never,
      network: "testnet",
      providers: {
        google: {
          clientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID!,
          redirectUrl: window.location.origin,
        },
      },
    } as never);
    walletRef.current = (wallets as any).google;
    unregisterRef.current = unregister;
    say("Enoki Google wallet registered.");
    return () => unregisterRef.current?.();
  }, []);

  async function connect() {
    try {
      // Directly in the click handler so the Google popup is allowed.
      const { accounts } = await walletRef.current.features["standard:connect"].connect();
      accountRef.current = accounts[0];
      say(`Connected. Address: ${accounts[0].address}`);
    } catch (e) {
      say(`Connect failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async function finish() {
    try {
      const challengeRes = await fetch("/api/auth/challenge", {
        method: "POST",
        credentials: "include",
      });
      const { message } = await challengeRes.json();
      say(`Challenge status: ${challengeRes.status}`);
      const { signature } = await walletRef.current.features[
        "sui:signPersonalMessage"
      ].signPersonalMessage({
        message: new TextEncoder().encode(message),
        account: accountRef.current,
        chain: "sui:testnet",
      });
      say("zkLogin signature produced (not shown).");
      const res = await fetch("/api/auth/enoki", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: accountRef.current.address, signature }),
      });
      const data = await res.json().catch(() => ({}));
      say(
        `POST /api/auth/enoki status: ${res.status} user.auth=${data?.user?.auth} user.demo=${data?.user?.demo} user.id=${data?.user?.id}`,
      );
      const meRes = await fetch("/api/me", { credentials: "include" });
      const me = await meRes.json().catch(() => ({}));
      say(
        `GET /api/me status: ${meRes.status} user.auth=${me?.user?.auth} user.demo=${me?.user?.demo} address matches=${me?.user?.address === accountRef.current.address}`,
      );
    } catch (e) {
      say(`Finish failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async function reset() {
    try {
      await walletRef.current?.features["standard:disconnect"]?.disconnect();
    } catch {
      /* already disconnected */
    }
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    accountRef.current = null;
    say("Disconnected and logged out.");
  }

  return (
    <div>
      <button onClick={connect}>1. Connect with Google</button>{" "}
      <button onClick={finish}>2. Finish sign-in</button>{" "}
      <button onClick={reset}>Disconnect / reset</button>
      <pre>{log.join("\n")}</pre>
    </div>
  );
}

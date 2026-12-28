"use client";
import { api } from "@/frontend/api";
import { loadMe } from "@/frontend/session";

/**
 * Google sign-in and pledge signing through Enoki, the same flow proven
 * live on 27 Dec 2026 (docs/FRONTEND-BRIEF.md). The account object stays
 * in memory for this page only; the session itself is the httpOnly
 * cookie the API sets after verifying the signature.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
let provider: any = null;
let account: any = null;
let unregister: (() => void) | null = null;

export const googleConfigured = () =>
  Boolean(process.env.NEXT_PUBLIC_ENOKI_PUBLIC_KEY && process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

async function ensureProvider() {
  if (provider) return provider;
  if (!googleConfigured()) throw new Error("Google sign-in is not configured on this deployment. Use the demo entry.");
  const { registerEnokiWallets } = await import("@mysten/enoki");
  const { SuiGrpcClient } = await import("@mysten/sui/grpc");
  const registered = registerEnokiWallets({
    apiKey: process.env.NEXT_PUBLIC_ENOKI_PUBLIC_KEY!,
    client: new SuiGrpcClient({ network: "testnet", baseUrl: "https://fullnode.testnet.sui.io:443" }) as never,
    network: "testnet",
    providers: {
      google: {
        clientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID!,
        redirectUrl: window.location.origin,
      },
    },
  } as never);
  provider = (registered.wallets as any).google;
  unregister = registered.unregister;
  if (!provider) throw new Error("Google sign-in could not start. Try the demo entry.");
  return provider;
}

async function connect() {
  const p = await ensureProvider();
  if (!account) {
    const { accounts } = await p.features["standard:connect"].connect();
    account = accounts[0];
  }
  return { provider: p, account };
}

/** Popup may appear: callers warn the reader before invoking this. */
export async function googleSignIn() {
  const { provider: p, account: acc } = await connect();
  const { message } = await api.authChallenge();
  const { signature } = await p.features["sui:signPersonalMessage"].signPersonalMessage({
    message: new TextEncoder().encode(message),
    account: acc,
    chain: "sui:testnet",
  });
  const r = await api.enokiSignIn(acc.address, signature);
  await loadMe(true);
  return r;
}

export interface SignedTx { digest: string; explorer: string; pledgeId: string | null }

/**
 * Sponsor, sign and execute a prepared transaction, then read the
 * created pledge object id from the transaction effects so the caller
 * can attach it (the API verifies it before attaching anything).
 */
export async function sponsorSignExecute(txKindBytes: string): Promise<SignedTx> {
  const { provider: p, account: acc } = await connect();
  const { Transaction } = await import("@mysten/sui/transactions");
  let executed: { digest: string; explorer: string };
  let sponsored: { bytes: string; digest: string } | null = null;
  try {
    sponsored = await api.sponsorTx(txKindBytes, acc.address);
  } catch {
    sponsored = null; // fall through to self-paid below
  }
  if (sponsored) {
    const { signature } = await p.features["sui:signTransaction"].signTransaction({
      transaction: Transaction.from(sponsored.bytes),
      account: acc,
      chain: "sui:testnet",
    });
    executed = await api.executeTx(sponsored.digest, signature);
  } else {
    // Sponsoring unavailable: the reader pays the tiny testnet fee from
    // their own claimed test SUI, so a pledge never blocks on Enoki.
    const { SuiGrpcClient } = await import("@mysten/sui/grpc");
    const client = new SuiGrpcClient({ network: "testnet", baseUrl: "https://fullnode.testnet.sui.io:443" });
    const tx = Transaction.fromKind(txKindBytes);
    tx.setSender(acc.address);
    const bytes = await tx.build({ client: client as never });
    const { signature } = await p.features["sui:signTransaction"].signTransaction({
      transaction: Transaction.from(bytes),
      account: acc,
      chain: "sui:testnet",
    });
    const result: any = await client.executeTransaction({
      transaction: bytes,
      signatures: [signature],
      include: { effects: true },
    } as never);
    const txr = result?.Transaction ?? result?.FailedTransaction;
    if (!txr?.digest || txr?.status?.success === false) {
      throw new Error("Your pledge did not go through. No money was taken. Claim test funds and try again.");
    }
    executed = { digest: txr.digest, explorer: `https://suiscan.xyz/testnet/tx/${txr.digest}` };
  }
  let pledgeId: string | null = null;
  try {
    const { SuiGrpcClient } = await import("@mysten/sui/grpc");
    const client = new SuiGrpcClient({ network: "testnet", baseUrl: "https://fullnode.testnet.sui.io:443" });
    await client.waitForTransaction({ digest: executed.digest });
    const tx = (await client.getTransaction({
      digest: executed.digest,
      include: { effects: true, objectTypes: true },
    } as never)) as any;
    const txr = tx?.Transaction ?? tx?.FailedTransaction ?? tx;
    const types: Record<string, string> = txr?.objectTypes ?? {};
    const created = (txr?.effects?.changedObjects ?? [])
      .filter((o: any) => o.inputState === "DoesNotExist" && o.outputState !== "DoesNotExist")
      .map((o: any) => ({ objectId: String(o.objectId), type: types[String(o.objectId)] }));
    pledgeId = created.find((o: any) => o.type?.includes("::pledge::Pledge<"))?.objectId ?? null;
  } catch { /* attach step reports plainly if the id is missing */ }
  return { digest: executed.digest, explorer: executed.explorer, pledgeId };
}

export function resetEnoki() {
  account = null;
  try { unregister?.(); } catch {}
  provider = null;
  unregister = null;
}

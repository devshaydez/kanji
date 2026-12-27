import { suiClient } from "./chain";

/**
 * Verify a sign-in personal-message signature. A real Sui client is
 * always passed: zkLogin signatures cannot be verified offline, the
 * node must check them (and address aliases) for the account.
 * Proven with a stubbed client in tests, a real Ed25519 signature
 * against testnet in the fix round, and a live Google sign-in through
 * Enoki zkLogin on 27 Dec 2026 (chain/evidence-api.json zkloginProof).
 */
export async function verifySignInSignature(
  message: string,
  signature: string,
  address: string,
  client: unknown = suiClient(),
): Promise<void> {
  const { verifyPersonalMessageSignature } = await import("@mysten/sui/verify");
  await verifyPersonalMessageSignature(new TextEncoder().encode(message), signature, {
    address,
    client: client as never,
  });
}

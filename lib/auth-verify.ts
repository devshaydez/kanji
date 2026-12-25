import { suiClient } from "./chain";

/**
 * Verify a sign-in personal-message signature. A real Sui client is
 * always passed: zkLogin signatures cannot be verified offline, the
 * node must check them (and address aliases) for the account.
 * Proven with a stubbed client in tests and a real Ed25519 signature
 * against testnet in the fix round; a live zkLogin signature still
 * needs Enoki and Google keys configured before it can be proven end
 * to end, and is not claimed until then.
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

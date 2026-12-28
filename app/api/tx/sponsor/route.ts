import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { env } from "@/lib/config";
import { allowedMoveCallTargets } from "@/lib/chain";
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("sponsor", user.id, 20, 3600_000);
  if (limited) return limited;
  if (!env("ENOKI_PRIVATE_KEY")) return err("Sponsored transactions are not configured on this deployment (Enoki private key missing)", 503);
  const b = await body(req);
  const txKindBytes = String(b.txKindBytes || "");
  const sender = String(b.sender || user.address || "");
  if (!txKindBytes || !sender) return err("Missing transaction or sender");
  const targets = allowedMoveCallTargets();
  if (!targets.length) return err("Chain ids are not configured, so there is no allowlist to sponsor against", 503);
  try {
    const { EnokiClient } = await import("@mysten/enoki");
    const client = new EnokiClient({ apiKey: env("ENOKI_PRIVATE_KEY") });
    const sponsored = await client.createSponsoredTransaction({
      network: "testnet", transactionKindBytes: txKindBytes, sender,
      allowedAddresses: [sender], allowedMoveCallTargets: targets,
    });
    return json({ bytes: sponsored.bytes, digest: sponsored.digest });
  } catch {
    // Plain copy only. The client falls back to paying its own testnet
    // fee from the reader's claimed test SUI, so this never blocks a pledge.
    return err("Fee sponsoring is unavailable right now. No money was taken.", 502);
  }
}

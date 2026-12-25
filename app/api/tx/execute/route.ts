import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { env } from "@/lib/config";
import { explorerTx } from "@/lib/chain";
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("sponsor-execute", user.id, 20, 3600_000);
  if (limited) return limited;
  if (!env("ENOKI_PRIVATE_KEY")) return err("Sponsored transactions are not configured on this deployment (Enoki private key missing)", 503);
  const b = await body(req);
  const digest = String(b.digest || ""); const signature = String(b.signature || "");
  if (!digest || !signature) return err("Missing digest or signature");
  try {
    const { EnokiClient } = await import("@mysten/enoki");
    const client = new EnokiClient({ apiKey: env("ENOKI_PRIVATE_KEY") });
    const result = await client.executeSponsoredTransaction({ digest, signature });
    return json({ digest: result.digest, explorer: explorerTx(result.digest) });
  } catch (e) { return err(`Execution failed: ${e instanceof Error ? e.message : "unknown"}`, 502); }
}

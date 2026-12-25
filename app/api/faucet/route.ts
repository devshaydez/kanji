import { json, err, body, rateLimit, clientKey } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { demoAddress } from "@/lib/chain";
/**
 * Test money faucet. Funds only the signed-in reader's own address (or
 * the server demo account for a demo user), never an arbitrary address
 * supplied in the request, and is limited per account and per
 * connection separately so creating fresh demo users does not reset it.
 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited =
    rateLimit("faucet-user", user.id, 3, 3600_000) ||
    rateLimit("faucet-ip", clientKey(req), 3, 3600_000);
  if (limited) return limited;
  const b = await body(req);
  const own = user.demo ? demoAddress() || user.address || "" : user.address || "";
  if (typeof b.address === "string" && b.address && b.address.toLowerCase() !== own.toLowerCase())
    return err("Test money can only be sent to your own account address.", 403);
  const address = own;
  if (!/^0x[0-9a-fA-F]{64}$/.test(address)) return err("No valid testnet address to fund. Sign in with Google or configure the demo account.");
  try {
    const { getFaucetHost, requestSuiFromFaucetV2 } = await import("@mysten/sui/faucet");
    const result = await requestSuiFromFaucetV2({ host: getFaucetHost("testnet"), recipient: address });
    return json({ ok: true, address, result, note: "Test money requested. It is fake and has no real value." });
  } catch (e) { return err(`Faucet request failed: ${e instanceof Error ? e.message : "unknown"}`, 502); }
}

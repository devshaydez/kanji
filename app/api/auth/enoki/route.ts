import { cookies } from "next/headers";
import { json, err, body, rateLimit, clientKey } from "@/lib/http";
import { getState, saveState, newUser } from "@/lib/store";
import { setSession } from "@/lib/auth";
import { configStatus } from "@/lib/config";
import { verifySignInSignature } from "@/lib/auth-verify";
/**
 * Google sign-in via Enoki: the browser registers the Enoki Google account,
 * connects, and signs a one-time challenge message. The server verifies that
 * signature against the claimed address before creating a session, so an
 * address alone is never trusted.
 */
export async function POST(req: Request) {
  const limited = rateLimit("signup", clientKey(req), 20, 3600_000);
  if (limited) return limited;
  const c = configStatus();
  if (!c.enokiPublic || !c.googleClient) return err("Google sign-in is not configured on this deployment yet", 503);
  const b = await body(req);
  const address = String(b.address || "");
  const signature = String(b.signature || "");
  const nonce = (await cookies()).get("kanji_challenge")?.value;
  if (!address || !signature || !nonce) return err("Missing sign-in proof", 400);
  if (!/^0x[0-9a-fA-F]{64}$/.test(address)) return err("Sign-in proof did not verify", 401);
  // One-time challenge: consume it before verification so a captured
  // address and signature cannot be replayed inside the window.
  (await cookies()).delete("kanji_challenge");
  const message = `Sign in to Kanji. This proves this account is yours. It moves no money. Code: ${nonce}`;
  try {
    // A real Sui client is passed inside verifySignInSignature:
    // zkLogin signatures cannot be verified offline.
    await verifySignInSignature(message, signature, address);
  } catch { return err("Sign-in proof did not verify", 401); }
  const state = await getState();
  let user = state.users.find((u) => u.address === address && !u.demo);
  if (!user) { user = newUser("Reader", false, "google-enoki", address); state.users.push(user); }
  await saveState();
  await setSession(user.id);
  return json({ user });
}

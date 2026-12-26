import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { getState, reloadState, type User } from "./store";
const secret = () => process.env.SESSION_SECRET || "dev-only-fallback-change-me";
export const sessionSecretIsDevFallback = () => !process.env.SESSION_SECRET;
function sign(payload: string) { return createHmac("sha256", secret()).update(payload).digest("base64url"); }
export async function setSession(userId: string) {
  const payload = Buffer.from(JSON.stringify({ userId, exp: Date.now() + 30 * 86400_000 })).toString("base64url");
  const jar = await cookies();
  jar.set("kanji_session", `${payload}.${sign(payload)}`, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 86400, secure: process.env.NODE_ENV === "production" });
}
export async function clearSession() { (await cookies()).delete("kanji_session"); }
export async function currentUser(): Promise<User | null> {
  const raw = (await cookies()).get("kanji_session")?.value;
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (data.exp < Date.now()) return null;
    let state = await getState();
    let user = state.users.find((u) => u.id === data.userId);
    if (!user) {
      // Another serverless instance may have created this user after
      // this instance cached its snapshot. Reload once before refusing.
      state = await reloadState();
      user = state.users.find((u) => u.id === data.userId);
    }
    return user ?? null;
  } catch { return null; }
}

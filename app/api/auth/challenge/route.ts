import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { json, err } from "@/lib/http";
import { configStatus } from "@/lib/config";
export async function POST() {
  const c = configStatus();
  if (!c.enokiPublic || !c.googleClient) return err("Google sign-in is not configured on this deployment yet", 503);
  const nonce = randomBytes(16).toString("hex");
  const message = `Sign in to Kanji. This proves this account is yours. It moves no money. Code: ${nonce}`;
  (await cookies()).set("kanji_challenge", nonce, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600, secure: process.env.NODE_ENV === "production" });
  return json({ message });
}

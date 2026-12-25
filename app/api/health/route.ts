import { json } from "@/lib/http";
import { configStatus, publicChainInfo } from "@/lib/config";
import { getState, storeKind } from "@/lib/store";
import { sessionSecretIsDevFallback } from "@/lib/auth";
export const dynamic = "force-dynamic";
export async function GET() {
  const configured = configStatus();
  let storeError: string | null = null;
  try { await getState(); } catch (e) { storeError = e instanceof Error ? e.message : "store load failed"; }
  return json({
    ok: !storeError,
    network: "testnet",
    configured,
    chain: { configured: configured.chain, ...publicChainInfo() },
    charityIsPlaceholder: configured.charityIsPlaceholder,
    store: storeKind(),
    storeError,
    sessionSecretDevFallback: sessionSecretIsDevFallback(),
  });
}

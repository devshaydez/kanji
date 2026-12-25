import { json } from "@/lib/http";
import { configStatus, publicChainInfo } from "@/lib/config";
import { storeKind } from "@/lib/store";
import { sessionSecretIsDevFallback } from "@/lib/auth";
export const dynamic = "force-dynamic";
export async function GET() {
  const configured = configStatus();
  return json({
    ok: true,
    network: "testnet",
    configured,
    chain: { configured: configured.chain, ...publicChainInfo() },
    charityIsPlaceholder: configured.charityIsPlaceholder,
    store: storeKind(),
    sessionSecretDevFallback: sessionSecretIsDevFallback(),
  });
}

import { json, err } from "@/lib/http";
import { checkCronAuth } from "@/lib/cron-auth";
import { quoteSuiForDbusdc } from "@/lib/chain";
import { env } from "@/lib/config";

/**
 * Daily DeepBook liquidity check. The operator-seeded margin bid
 * expires within 3 days, so this verifies the SUI to DBUSDC quote is
 * still live and reports plainly when it has lapsed. Placing a fresh
 * bid needs the operator keys file, which is deliberately not in
 * Vercel env; the recurring refresh runs in GitHub Actions
 * (.github/workflows/deepbook-refresh.yml) when the KANJI_KEYS_JSON
 * repository secret is set. This endpoint never exposes keys.
 */
const OPERATOR_ADDRESS = "0x0000000000000000000000000000000000000000000000000000000000000000";

async function run(req: Request) {
  const auth = checkCronAuth(req);
  if (!auth.ok) return err(auth.error, auth.status);
  const quote = await quoteSuiForDbusdc(OPERATOR_ADDRESS, 1).catch((e: unknown) => ({
    error: e instanceof Error ? e.message : String(e),
  }));
  const live = "quoteOut" in quote && quote.quoteOut > 0;
  return json({
    ok: live,
    checkedAt: new Date().toISOString(),
    quote,
    refresh: live
      ? "Bid live. Scheduled refresh runs every 2 days in GitHub Actions."
      : "Bid lapsed or quote failed. Refresh with FORCE_BID_REFRESH=1 chain/scripts/10-deepbook-margin.ts or the deepbook-refresh workflow.",
    operatorKeyInEnv: Boolean(env("KANJI_OPERATOR_SECRET_KEY")),
  });
}
export const GET = run;
export const POST = run;

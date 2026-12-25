import { json } from "@/lib/http";
import { configStatus, publicChainInfo } from "@/lib/config";
import { storeKind } from "@/lib/store";
import { pledgeDisclosure, TAGLINE } from "@/lib/lofi";
export const dynamic = "force-dynamic";
export async function GET() {
  return json({
    service: "kanji-api", status: "ok", network: "testnet", tagline: TAGLINE, disclosure: pledgeDisclosure(),
    note: "API only. Frontend design is supplied separately. See docs/FRONTEND-BRIEF.md and client/ SDK.",
    configured: configStatus(), chain: publicChainInfo(), store: storeKind(),
    endpoints: ["/privacy", "/terms", "/api/health", "/api/books", "/api/books/:id/pages", "/api/auth/demo", "/api/auth/challenge", "/api/auth/enoki", "/api/me", "/api/dashboard", "/api/history", "/api/badges", "/api/settings", "/api/goals", "/api/goals/:id/cancel", "/api/goals/:id/settle", "/api/goals/:id/badge", "/api/sessions/heartbeat", "/api/checkins", "/api/checkins/:id/answer", "/api/checkins/:id/retry-payout", "/api/goals/:id/reconcile", "/api/appeals", "/api/faucet", "/api/tx/sponsor", "/api/tx/execute", "/api/clubs", "/api/leaderboard", "/api/cron/reminders"],
  });
}

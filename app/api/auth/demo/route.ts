import { json, body, rateLimit, clientKey } from "@/lib/http";
import { getState, saveState, newUser, storeKind } from "@/lib/store";
import { setSession } from "@/lib/auth";
import { configStatus } from "@/lib/config";
import { demoAddress } from "@/lib/chain";
export async function POST(req: Request) {
  const limited = rateLimit("signup", clientKey(req), 20, 3600_000);
  if (limited) return limited;
  const b = await body(req);
  const state = await getState();
  const user = newUser(String(b.name || "Demo reader").slice(0, 40), true, "demo", demoAddress() ?? undefined);
  state.users.push(user);
  await saveState();
  await setSession(user.id);
  const c = configStatus();
  const onChainReady = c.demoAccount && c.pledgeCoinIsSui;
  return json({
    user,
    demo: true,
    onChainReady,
    store: storeKind(),
    note: onChainReady
      ? "Demo account is configured on the server. Demo pledges run on testnet in small amounts of demo test SUI, placed directly with no swap. Test money is fake."
      : c.demoAccount
        ? "Demo account is configured, but this deployment does not place demo pledges in test SUI, and the test pool cannot swap SUI for test dollars right now. Demo runs locally and is labelled not on-chain."
        : "Demo account is not configured on the server. Demo runs the reading and check-in cycle locally and is labelled not on-chain.",
  });
}

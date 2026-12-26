import { json, err, body, rateLimit, clientKey } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState, uid, type Goal } from "@/lib/store";
import { bookById, estPages } from "@/lib/books-data";
import { fetchBookText } from "@/lib/books-text";
import { canReadMaterial, materialBookId } from "@/lib/materials";
import { demoCapError, demoBalanceOk } from "@/lib/demo-caps";
import { planGoal } from "@/lib/rules";
import { decorateGoal, pledgeDisclosure, TAGLINE } from "@/lib/lofi";
import {
  SUI_TYPE,
  configStatus,
  demoPledgeMist,
  pledgeCoinIsSui,
  pledgeCoinType,
} from "@/lib/config";
import {
  buildDemoPledgeTx,
  buildPledgeTx,
  getBalances,
  keypairFromEnv,
  signAndExecute,
  suiClient,
} from "@/lib/chain";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  return json({ tagline: TAGLINE, disclosure: pledgeDisclosure(), goals: state.goals.filter((g) => g.userId === user.id).map(decorateGoal) });
}
/**
 * Create a goal and its pledge.
 * Demo: when the demo account is configured and this deployment places
 * pledges in test SUI (NEXT_PUBLIC_PLEDGE_COIN_TYPE=0x2::sui::SUI), the
 * server places a real pledge on testnet from a small split of the demo
 * account balance and stores the pledge object id from the transaction.
 * No swap is claimed, because the test pool has no buyers for SUI right
 * now. Without that setup the demo goal is local and labelled not
 * on-chain.
 * Signed-in reader: one transaction with the DeepBook swap and
 * create_pledge is prepared for client signing through the sponsor flow.
 * The swap is quoted first; when the pool cannot fill it, this returns a
 * plain error, creates no goal and takes no money.
 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const b = await body(req);
  const state0 = await getState();
  // Group terms: joining a group goal inherits material, schedule, pledge.
  const club = b.expeditionId ? state0.clubs.find((c) => c.id === String(b.expeditionId)) : undefined;
  if (b.expeditionId && !club) return err("Expedition not found", 404);
  if (club && !club.members.includes(user.id))
    return err("Join that expedition first, then lock your own pledge.", 403);
  const materialId = String(b.materialId || club?.materialId || "") || undefined;
  const material = materialId ? state0.materials.find((m) => m.id === materialId) : undefined;
  if (materialId && !material) return err("Material not found", 404);
  if (material && !canReadMaterial(state0, material, user.id))
    return err("That material is not shared with you.", 403);
  if (material && material.status === "removed")
    return err("That material was removed, so no new pledge can start on it.", 409);
  const book = material ? undefined : bookById(String(b.bookId || club?.bookId || ""));
  if (!material && !book) return err("Book not found", 404);
  const bookId = material ? materialBookId(material.id) : book!.id;
  const bookTitle = material ? material.title : book!.title;
  const demo = Boolean(b.demo) || user.demo;
  const pledgeDollars = Number(b.pledgeDollars ?? club?.pledgeDollars ?? 10);
  if (![5, 10, 20].includes(pledgeDollars))
    return err("Choose a fixed pledge of 5, 10 or 20 test dollars");
  const milestoneCount = Math.min(12, Math.max(1, Number(b.milestoneCount ?? club?.schedule?.milestoneCount ?? 4)));
  const ip = clientKey(req);
  if (demo) {
    const limited = rateLimit("demo-goals", user.id, 6, 3600_000) || rateLimit("demo-goals-ip", ip, 20, 3600_000);
    if (limited) return limited;
    const capError = demoCapError((await getState()).goals, { userId: user.id, ip });
    if (capError) return err(capError, 429);
  }
  const now = Date.now();
  const clubDurationMs = club?.schedule?.endDate
    ? Math.max(3600_000, Date.parse(club.schedule.endDate) - now)
    : null;
  const durationMs = demo
    ? Math.min(60, Math.max(1, Number(b.demoMinutes ?? 10))) * 60_000
    : clubDurationMs ?? Math.min(90, Math.max(1, Number(b.days ?? 14))) * 86400_000;
  // Real goals: final deadline is goal end plus 3 days. Demo goals use a
  // short grace in minutes so settle can be shown in the demo cycle.
  const graceMs = demo
    ? Math.min(60, Math.max(0, Number(b.demoGraceMinutes ?? 5))) * 60_000
    : 3 * 86400_000;
  const finalDeadlineMs = now + durationMs + graceMs;
  // Milestones must cover the real paginated book, not the estimate, or
  // the reading gate could demand pages that do not exist.
  let totalPages = material ? material.totalPages : estPages(book!);
  if (!material) { try { totalPages = (await fetchBookText(book!)).pages.length; } catch { /* estimate stands, labelled in library */ } }
  const planned = planGoal({
    totalPages,
    milestoneCount,
    pledgeMicro: pledgeDollars * 1_000_000,
    startMs: now,
    durationMs,
  });
  const goal: Goal = {
    id: uid(),
    userId: user.id,
    bookId,
    bookTitle,
    materialId,
    expeditionId: club?.id,
    totalPages,
    pledgeMicro: pledgeDollars * 1_000_000,
    milestones: planned,
    createdAt: new Date(now).toISOString(),
    goalEnd: new Date(now + durationMs).toISOString(),
    finalDeadline: new Date(finalDeadlineMs).toISOString(),
    status: "active",
    demo,
    onChain: { onChain: false, note: "not on-chain" },
    returnedMicro: 0,
    charityMicro: 0,
    pagesRead: [],
    skimmedPages: [],
    bookmarks: [],
    currentPage: 1,
    createdIp: ip,
  };
  let txKindBytes: string | null = null;
  let quote: { quoteOut: number; deepRequired: number } | null = null;
  const c = configStatus();

  if (demo) {
    const kp = keypairFromEnv("DEMO_ACCOUNT_SECRET_KEY");
    if (kp && pledgeCoinIsSui()) {
      try {
        const amountMist = demoPledgeMist();
        const balances = await getBalances(kp.toSuiAddress());
        if (!demoBalanceOk(BigInt(balances.sui), amountMist)) {
          goal.onChain = {
            onChain: false,
            note: "Demo mode, not on-chain: the demo account balance is below the safety reserve, so no demo pledge was placed. The reading cycle still runs locally.",
          };
          const state = await getState();
          state.goals.push(goal);
          await saveState();
          return json({ goal: decorateGoal(goal), disclosure: pledgeDisclosure(), tagline: TAGLINE, txKindBytes: null, quote: null, onChain: { onChain: false, pledgeId: null, digest: null, explorer: null, coinType: null, amountRaw: null, note: goal.onChain.note }, configured: c, rules: { cancelWindowHours: 24, finalDeadlineDaysAfterGoalEnd: 3, demoGraceMinutes: graceMs / 60_000, testMoneyIsFake: true } }, 201);
        }
        const tx = buildDemoPledgeTx({
          sender: kp.toSuiAddress(),
          bookId,
          milestoneCount: planned.length,
          finalDeadlineMs,
          amountMist,
        });
        const result = await signAndExecute(tx, kp);
        goal.onChain = {
          onChain: Boolean(result.pledgeId),
          pledgeId: result.pledgeId,
          digest: result.digest,
          explorer: result.explorer,
          coinType: SUI_TYPE,
          amountRaw: amountMist.toString(),
          note: result.pledgeId
            ? `Demo pledge is on testnet: ${amountMist.toString()} mist of demo test SUI, placed directly with no swap. Test money is fake.`
            : "Demo pledge transaction landed but no pledge object was found in it. This goal is local only.",
        };
      } catch (e) {
        goal.onChain = {
          onChain: false,
          note: `Demo pledge did not go through: ${e instanceof Error ? e.message : "unknown error"}. This goal is local only until that is fixed.`,
        };
      }
    } else {
      goal.onChain = {
        onChain: false,
        note: kp
          ? "Demo mode, not on-chain: this deployment does not place demo pledges in test SUI, and the test pool cannot swap SUI for test dollars right now."
          : "Demo mode, not on-chain: the demo account is not configured on this deployment.",
      };
    }
  } else {
    if (!user.address)
      return err("Your account address is not known yet. Sign in again and retry.", 409);
    try {
      const built = await buildPledgeTx({
        sender: user.address,
        bookId,
        milestoneCount: planned.length,
        finalDeadlineMs,
        suiAmount: Number(b.suiForSwap ?? 1),
        minQuoteOut: pledgeDollars * 0.98,
        pledgeMicro: pledgeDollars * 1_000_000,
      });
      quote = { quoteOut: built.quote.quoteOut, deepRequired: built.quote.deepRequired };
      const kind = await built.tx.build({
        client: suiClient() as never,
        onlyTransactionKind: true,
      });
      txKindBytes = Buffer.from(kind).toString("base64");
      goal.onChain = {
        onChain: false,
        coinType: pledgeCoinType(),
        note: "Pledge transaction prepared. Sponsor and sign it to put it on testnet, then send back the pledge object id.",
      };
      goal.status = "awaiting-signature";
    } catch (e) {
      return err(e instanceof Error ? e.message : "The pledge could not be prepared.", 409);
    }
  }

  const state = await getState();
  state.goals.push(goal);
  await saveState();
  return json(
    {
      goal: decorateGoal(goal),
      disclosure: pledgeDisclosure(),
      tagline: TAGLINE,
      txKindBytes,
      quote,
      onChain: {
        onChain: Boolean(goal.onChain.onChain),
        pledgeId: goal.onChain.pledgeId ?? null,
        digest: goal.onChain.digest ?? null,
        explorer: goal.onChain.explorer ?? null,
        coinType: goal.onChain.coinType ?? null,
        amountRaw: goal.onChain.amountRaw ?? null,
        note: goal.onChain.note,
      },
      configured: c,
      rules: {
        cancelWindowHours: 24,
        finalDeadlineDaysAfterGoalEnd: 3,
        demoGraceMinutes: demo ? graceMs / 60_000 : null,
        testMoneyIsFake: true,
      },
    },
    201,
  );
}

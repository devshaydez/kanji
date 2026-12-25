/**
 * Proves the full demo cycle against a running server:
 * demo sign-in, demo goal with a real pledge on testnet when the demo
 * deployment is configured, real server-timed page read, check-in pass
 * with its on-chain leg, dashboard, then cancel, badge and settle legs
 * on their own demo goals. Reading time is real: the script waits the
 * server threshold for the shortest page it finds. The settle leg waits
 * for a one minute final deadline; SKIP_SETTLE_WAIT=1 skips it.
 * Usage: BASE_URL=http://localhost:3000 npm run demo-cycle
 */
const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
let cookie = "";
async function call(path: string, init?: RequestInit) {
  const r = await fetch(`${BASE}${path}`, { headers: { "content-type": "application/json", cookie }, ...init });
  const setCookie = r.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${path} failed (${r.status}): ${JSON.stringify(data)}`);
  return data;
}
const post = (path: string, bodyObj: unknown) => call(path, { method: "POST", body: JSON.stringify(bodyObj) });
const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function passMilestone(goalId: string, milestoneIndex: number, pages: { text: string }[]) {
  const checkin = await post("/api/checkins", { goalId, milestoneIndex });
  console.log("check-in mode:", checkin.checkin.mode, "-", checkin.note);
  const excerpt = pages.map((p) => p.text).join(" ");
  const sentences = excerpt.split(/(?<=[.!?])\s+/).filter((s: string) => s.length > 50).slice(0, 6);
  for (let i = 0; i < 5; i++) {
    const answer = `From what I read: ${sentences[i % sentences.length]} ${sentences[(i + 2) % sentences.length]} That is the part that stayed with me because it shows what the narrator is dealing with in this section of the book.`;
    const r = await post(`/api/checkins/${checkin.checkin.id}/answer`, { answer });
    if (r.nextQuestion) { console.log("next question:", r.nextQuestion); continue; }
    return r;
  }
  throw new Error("check-in did not finish");
}

async function main() {
  const summary: Record<string, unknown> = {};
  const health = await call("/api/health");
  console.log("health:", JSON.stringify(health));
  summary.health = {
    chainConfigured: health.configured?.chain,
    charityIsPlaceholder: health.charityIsPlaceholder,
    demoAccount: health.configured?.demoAccount,
    verifier: health.configured?.verifier,
    pledgeCoinIsSui: health.configured?.pledgeCoinIsSui,
    walrusBooks: health.configured?.walrusBooks,
    store: health.store,
  };
  const demo = await post("/api/auth/demo", { name: "Demo judge" });
  console.log("demo sign-in:", demo.note);
  summary.demoOnChainReady = demo.onChainReady;

  const created = await post("/api/goals", { bookId: "yellow-wallpaper", pledgeDollars: 5, milestoneCount: 2, demo: true, demoMinutes: 30 });
  const goal = created.goal;
  console.log("goal:", goal.id, goal.bookTitle, "onChain:", JSON.stringify(created.onChain));
  summary.goal = { id: goal.id, onChain: created.onChain };

  const pages = await call(`/api/books/yellow-wallpaper/pages?from=1&count=20`);
  summary.bookSource = pages.source;
  const shortest = [...pages.pages].sort((a: { words: number }, b: { words: number }) => a.words - b.words)[0];
  const threshold = (shortest.words / 230) * 60 * 0.4;
  console.log(`reading page ${shortest.page} (${shortest.words} words, threshold ${threshold.toFixed(1)}s, source ${pages.source})`);
  await post("/api/sessions/heartbeat", { goalId: goal.id, page: shortest.page, words: shortest.words, scrollEnd: true });
  const started = Date.now();
  while ((Date.now() - started) / 1000 < threshold + 1) {
    await sleep(5000);
    const hb = await post("/api/sessions/heartbeat", { goalId: goal.id, page: shortest.page, words: shortest.words, scrollEnd: true, idleSeconds: 0 });
    console.log("  activeSeconds:", hb.activeSeconds);
  }
  const done = await post("/api/sessions/heartbeat", { goalId: goal.id, page: shortest.page, words: shortest.words, scrollEnd: true, action: "complete" });
  console.log("page result:", JSON.stringify(done.result));
  summary.page = { page: shortest.page, words: shortest.words, result: done.result, pagesRead: done.pagesRead };

  const result = await passMilestone(goal.id, 0, pages.pages.slice(0, 7));
  console.log("check-in result:", JSON.stringify(result, null, 2));
  summary.checkin = {
    passed: result.passed, mode: result.mode, percent: result.percent,
    legs: result.legs, onChain: result.onChain,
  };

  const dashboard = await call("/api/dashboard");
  console.log("dashboard totals:", JSON.stringify(dashboard.totals));
  summary.dashboardTotals = dashboard.totals;

  // Cancel leg on its own goal, nothing passed yet.
  const cancelGoal = await post("/api/goals", { bookId: "alice", pledgeDollars: 5, milestoneCount: 2, demo: true, demoMinutes: 30 });
  const cancelled = await post(`/api/goals/${cancelGoal.goal.id}/cancel`, {});
  console.log("cancel:", JSON.stringify(cancelled.onChain));
  summary.cancel = { goalId: cancelGoal.goal.id, create: cancelGoal.onChain, onChain: cancelled.onChain };

  // Badge leg: one milestone goal, pass it, mint.
  const badgeGoal = await post("/api/goals", { bookId: "yellow-wallpaper", pledgeDollars: 5, milestoneCount: 1, demo: true, demoMinutes: 30 });
  const badgePass = await passMilestone(badgeGoal.goal.id, 0, pages.pages);
  const badge = await post(`/api/goals/${badgeGoal.goal.id}/badge`, {});
  console.log("badge:", JSON.stringify(badge.onChain));
  summary.badge = {
    goalId: badgeGoal.goal.id, create: badgeGoal.onChain,
    passOnChain: badgePass.onChain, onChain: badge.onChain,
  };

  // Settle leg: final deadline one minute out, wait, settle.
  if (process.env.SKIP_SETTLE_WAIT === "1") {
    summary.settle = { skipped: true };
  } else {
    const settleGoal = await post("/api/goals", { bookId: "alice", pledgeDollars: 5, milestoneCount: 2, demo: true, demoMinutes: 1, demoGraceMinutes: 0 });
    const waitMs = Date.parse(settleGoal.goal.finalDeadline) - Date.now() + 3000;
    console.log(`settle goal final deadline ${settleGoal.goal.finalDeadline}, waiting ${Math.ceil(waitMs / 1000)}s`);
    if (waitMs > 0) await sleep(waitMs);
    const settled = await post(`/api/goals/${settleGoal.goal.id}/settle`, {});
    console.log("settle:", JSON.stringify(settled.onChain));
    summary.settle = { goalId: settleGoal.goal.id, create: settleGoal.onChain, onChain: settled.onChain, charityMicro: settled.charityMicro };
  }

  console.log("SUMMARY_JSON_BEGIN");
  console.log(JSON.stringify(summary, null, 2));
  console.log("SUMMARY_JSON_END");
}
main().catch((e) => { console.error(e); process.exit(1); });

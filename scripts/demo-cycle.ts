/**
 * Proves the full demo cycle against a running server, inside the demo
 * caps (one active demo goal at a time, so legs run in sequence):
 * demo sign-in, cancel leg, main leg (12 short milestones on the
 * shortest book, read every page of milestone 0 for real, check-in
 * pass with its on-chain leg, then settle after the short final
 * deadline), badge leg (one milestone, read every page, pass, mint).
 * Reading time is real: each page waits its server threshold. The
 * badge leg reads the whole short book, so the full run takes roughly
 * a quarter of an hour. SKIP_BADGE=1 skips the badge leg.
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

/** Read one page for real: heartbeat until the server threshold passes. */
async function readPage(goalId: string, page: { page: number; words: number }) {
  const threshold = (page.words / 230) * 60 * 0.4;
  console.log(`reading page ${page.page} (${page.words} words, threshold ${threshold.toFixed(1)}s)`);
  await post("/api/sessions/heartbeat", { goalId, page: page.page, scrollEnd: true });
  const started = Date.now();
  while ((Date.now() - started) / 1000 < threshold + 1) {
    await sleep(5000);
    const hb = await post("/api/sessions/heartbeat", { goalId, page: page.page, scrollEnd: true, idleSeconds: 0 });
    console.log("  activeSeconds:", hb.activeSeconds);
  }
  const done = await post("/api/sessions/heartbeat", { goalId, page: page.page, scrollEnd: true, action: "complete" });
  console.log("page result:", JSON.stringify(done.result));
  if (!done.result?.counted) throw new Error(`page ${page.page} did not count: ${JSON.stringify(done.result)}`);
  return done;
}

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

  // Cancel leg first: nothing passed, full refund, frees the demo slot.
  const cancelGoal = await post("/api/goals", { bookId: "alice", pledgeDollars: 5, milestoneCount: 2, demo: true, demoMinutes: 30 });
  const cancelled = await post(`/api/goals/${cancelGoal.goal.id}/cancel`, {});
  console.log("cancel:", JSON.stringify(cancelled.onChain));
  summary.cancel = { goalId: cancelGoal.goal.id, create: cancelGoal.onChain, onChain: cancelled.onChain };

  // Main leg: shortest book, 12 milestones so milestone 0 is one page.
  // Short final deadline so the settle leg runs on the same goal.
  const created = await post("/api/goals", { bookId: "yellow-wallpaper", pledgeDollars: 5, milestoneCount: 12, demo: true, demoMinutes: 4, demoGraceMinutes: 0 });
  const goal = created.goal;
  console.log("goal:", goal.id, goal.bookTitle, "onChain:", JSON.stringify(created.onChain));
  summary.goal = { id: goal.id, onChain: created.onChain, milestone0: goal.milestones[0] };

  const pages = await call(`/api/books/yellow-wallpaper/pages?from=1&count=20`);
  summary.bookSource = pages.source;
  const m0 = goal.milestones[0];
  for (let p = m0.startPage; p <= m0.endPage; p++) {
    await readPage(goal.id, pages.pages[p - 1]);
  }
  const result = await passMilestone(goal.id, 0, pages.pages.slice(m0.startPage - 1, m0.endPage));
  console.log("check-in result:", JSON.stringify(result, null, 2));
  summary.checkin = { passed: result.passed, mode: result.mode, percent: result.percent, legs: result.legs, onChain: result.onChain };

  const dashboard = await call("/api/dashboard");
  console.log("dashboard totals:", JSON.stringify(dashboard.totals));
  summary.dashboardTotals = dashboard.totals;

  // Settle leg: wait for the short final deadline, unpassed shares to charity.
  const waitMs = Date.parse(goal.finalDeadline) - Date.now() + 3000;
  console.log(`settle final deadline ${goal.finalDeadline}, waiting ${Math.max(0, Math.ceil(waitMs / 1000))}s`);
  if (waitMs > 0) await sleep(waitMs);
  const settled = await post(`/api/goals/${goal.id}/settle`, {});
  console.log("settle:", JSON.stringify(settled.onChain));
  summary.settle = { goalId: goal.id, onChain: settled.onChain, charityMicro: settled.charityMicro };

  // Badge leg: one milestone, read every page, pass, mint.
  if (process.env.SKIP_BADGE === "1") {
    summary.badge = { skipped: true };
  } else {
    const badgeGoal = await post("/api/goals", { bookId: "yellow-wallpaper", pledgeDollars: 5, milestoneCount: 1, demo: true, demoMinutes: 60 });
    const bm = badgeGoal.goal.milestones[0];
    for (let p = bm.startPage; p <= bm.endPage; p++) {
      await readPage(badgeGoal.goal.id, pages.pages[p - 1]);
    }
    const badgePass = await passMilestone(badgeGoal.goal.id, 0, pages.pages);
    const badge = await post(`/api/goals/${badgeGoal.goal.id}/badge`, {});
    console.log("badge:", JSON.stringify(badge.onChain));
    summary.badge = { goalId: badgeGoal.goal.id, create: badgeGoal.onChain, passOnChain: badgePass.onChain, onChain: badge.onChain };
  }

  console.log("SUMMARY_JSON_BEGIN");
  console.log(JSON.stringify(summary, null, 2));
  console.log("SUMMARY_JSON_END");
}
main().catch((e) => { console.error(e); process.exit(1); });

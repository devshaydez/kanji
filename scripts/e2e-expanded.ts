/**
 * Expanded-scope live cycle: expedition + vouch, journal Seal/Walrus,
 * voice check-in (first answer audio), payout, dispute in grace with
 * reviewer uphold. Usage:
 * BASE_URL=https://kanji-api-tau.vercel.app VOICE_FILE=/tmp/answer.wav \
 * REVIEWER_SECRET_FILE=/path/outside/repo npx tsx scripts/e2e-expanded.ts
 * Writes chain/evidence-api.json expandedCycle.
 */
import { readFileSync, writeFileSync } from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function client() {
  let cookie = "";
  async function call(path: string, init?: RequestInit, okStatuses: number[] = []) {
    const r = await fetch(`${BASE}${path}`, {
      headers: { "content-type": "application/json", cookie },
      ...init,
    });
    const set = r.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const data = await r.json().catch(() => ({}));
    if (!r.ok && !okStatuses.includes(r.status)) {
      throw new Error(`${path} ${r.status}: ${JSON.stringify(data).slice(0, 400)}`);
    }
    return { status: r.status, data };
  }
  const post = (path: string, body: unknown, ok: number[] = []) =>
    call(path, { method: "POST", body: JSON.stringify(body) }, ok);
  return { call, post };
}

async function readPage(a: ReturnType<typeof client>, goalId: string, page: { page: number; words: number }) {
  const threshold = (page.words / 230) * 60 * 0.4;
  console.log(`reading page ${page.page}, threshold ${threshold.toFixed(1)}s`);
  await a.post("/api/sessions/heartbeat", { goalId, page: page.page, scrollEnd: true });
  const started = Date.now();
  while ((Date.now() - started) / 1000 < threshold + 1) {
    await sleep(5000);
    await a.post("/api/sessions/heartbeat", { goalId, page: page.page, scrollEnd: true, idleSeconds: 0 });
  }
  const done = await a.post("/api/sessions/heartbeat", { goalId, page: page.page, scrollEnd: true, action: "complete" });
  if (!done.data.result?.counted) throw new Error(`page not counted ${JSON.stringify(done.data)}`);
}

async function main() {
  const out: Record<string, unknown> = { at: new Date().toISOString(), base: BASE };
  const a = client();
  const b = client();
  const health = (await a.call("/api/health")).data;
  out.health = { packageId: health.chain?.packageId, store: health.store, reviewerCap: health.configured?.reviewerCap, gemini: health.configured?.gemini };
  console.log("health", out.health);
  await a.post("/api/auth/demo", { name: "Expedition reader" });
  await b.post("/api/auth/demo", { name: "Expedition mate" });

  const exp = (await a.post("/api/expeditions", { bookId: "yellow-wallpaper", name: "Summit crew" })).data;
  out.expedition = { id: exp.expedition.id, inviteCode: exp.expedition.inviteCode };
  const joined = (await b.post(`/api/expeditions/${exp.expedition.id}/join`, { inviteCode: exp.expedition.inviteCode })).data;
  out.expeditionJoinedMembers = joined.expedition.members.length;
  console.log("expedition", out.expedition, "members", out.expeditionJoinedMembers);

  const created = (await a.post("/api/goals", {
    bookId: "yellow-wallpaper", pledgeDollars: 5, milestoneCount: 12, demo: true, demoMinutes: 30,
    expeditionId: exp.expedition.id,
  })).data;
  const goal = created.goal;
  out.goal = { id: goal.id, onChain: created.onChain, grace: goal.grace };
  console.log("goal", goal.id, created.onChain);

  const vouch = (await b.post(`/api/expeditions/${exp.expedition.id}/vouch`, {
    goalId: goal.id, milestoneIndex: 0, note: "Saw them reading at camp.",
  })).data;
  out.vouch = { id: vouch.vouch.id, milestoneStatus: vouch.milestoneStatus, note: vouch.note };
  console.log("vouch", out.vouch);

  const note = (await a.post("/api/journal", {
    title: "First camp", text: "The house feels like a cage already. John means well and that makes it worse.",
    bookId: "yellow-wallpaper",
  })).data;
  out.journal = { id: note.note.id, blobId: note.note.blobId, encrypted: note.encrypted };
  const readBack = (await a.call(`/api/journal/${note.note.id}`)).data;
  out.journalReadBackMatches = readBack.note.text.includes("cage already");
  const denied = await b.call(`/api/journal/${note.note.id}`, undefined, [404]);
  out.journalWrongOwnerStatus = denied.status;
  console.log("journal", out.journal, "readback", out.journalReadBackMatches, "wrong owner", denied.status);

  const pages = (await a.call("/api/books/yellow-wallpaper/pages?from=1&count=20")).data;
  const m0 = goal.milestones[0];
  for (let p = m0.startPage; p <= m0.endPage; p++) await readPage(a, goal.id, pages.pages[p - 1]);

  let checkin: Record<string, any> | null = null;
  for (let i = 0; i < 5 && !checkin; i++) {
    const r = await a.post("/api/checkins", { goalId: goal.id, milestoneIndex: 0 }, [502, 503]);
    if (r.status === 200 || r.status === 201) checkin = r.data;
    else { console.log("checkin create retry", r.status); await sleep(15000); }
  }
  if (!checkin) throw new Error("checkin create kept failing");
  console.log("checkin mode", checkin.checkin.mode, "q:", checkin.question);
  out.checkinMode = checkin.checkin.mode;

  const excerpt = pages.pages.slice(m0.startPage - 1, m0.endPage).map((p: { text: string }) => p.text).join(" ");
  const sentences = excerpt.split(/(?<=[.!?])\s+/).filter((s: string) => s.length > 50).slice(0, 6);
  let result: Record<string, unknown> | null = null;

  if (process.env.VOICE_FILE) {
    const audio = readFileSync(process.env.VOICE_FILE);
    const voice = await a.post(`/api/checkins/${checkin.checkin.id}/voice`, {
      audioBase64: audio.toString("base64"), mimeType: "audio/wav",
    }, [200, 400, 502, 503]);
    out.voiceFirstAnswer = {
      status: voice.status,
      transcript: voice.data.transcript ?? null,
      nextQuestion: voice.data.nextQuestion ?? null,
      error: voice.data.error ?? null,
    };
    console.log("voice", JSON.stringify(out.voiceFirstAnswer).slice(0, 500));
    if (voice.data.passed !== undefined && !voice.data.nextQuestion) result = voice.data;
  }
  for (let i = 0; i < 6 && !result; i++) {
    const answer = `From what I read: ${sentences[i % sentences.length]} ${sentences[(i + 2) % sentences.length]} That stayed with me because it shows what the narrator is dealing with here.`;
    const r = (await a.post(`/api/checkins/${checkin.checkin.id}/answer`, { answer })).data;
    if (r.nextQuestion) { console.log("next q:", r.nextQuestion); continue; }
    result = r;
  }
  if (!result) throw new Error("checkin did not finish");
  out.checkinResult = {
    passed: result.passed, mode: result.mode, percent: result.percent,
    pendingPayout: result.pendingPayout ?? false, onChain: result.onChain, legs: result.legs,
  };
  console.log("checkin result", JSON.stringify(out.checkinResult).slice(0, 600));

  // Free the demo slot, then dispute leg on a short-deadline goal.
  const cancelled = (await a.post(`/api/goals/${goal.id}/cancel`, {}, [200, 409])).data;
  out.cancelMainGoal = cancelled.onChain ?? cancelled.error ?? null;

  const dGoal = (await a.post("/api/goals", {
    bookId: "yellow-wallpaper", pledgeDollars: 5, milestoneCount: 2, demo: true, demoMinutes: 1,
  })).data;
  out.disputeGoal = { id: dGoal.goal.id, onChain: dGoal.onChain, finalDeadline: dGoal.goal.finalDeadline };
  console.log("dispute goal", dGoal.goal.id, dGoal.onChain);
  const waitMs = Date.parse(dGoal.goal.finalDeadline) - Date.now() + 2000;
  if (waitMs > 0) { console.log(`waiting ${Math.ceil(waitMs / 1000)}s into grace`); await sleep(waitMs); }

  const settleEarly = await a.post(`/api/goals/${dGoal.goal.id}/settle`, {}, [409]);
  out.settleInGrace = { status: settleEarly.status, error: settleEarly.data.error };
  console.log("settle in grace refused", out.settleInGrace);

  const dispute = (await a.post("/api/disputes", {
    goalId: dGoal.goal.id, milestoneIndex: 0,
    reason: "I read this section and the check-in was cut off by the deadline; asking for a human review.",
  })).data;
  out.dispute = { id: dispute.dispute.id, status: dispute.dispute.status, onChain: dispute.onChain };
  console.log("dispute", out.dispute);

  const settleHeld = await a.post(`/api/goals/${dGoal.goal.id}/settle`, {}, [409]);
  out.settleUnderDispute = { status: settleHeld.status, error: settleHeld.data.error };

  const secretFile = process.env.REVIEWER_SECRET_FILE;
  if (secretFile) {
    const secret = readFileSync(secretFile, "utf8").trim();
    const r = await fetch(`${BASE}/api/disputes/${dispute.dispute.id}/resolve`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-reviewer-secret": secret },
      body: JSON.stringify({ decision: "upheld", note: "Reviewer confirmed the reading record." }),
    });
    const data = await r.json().catch(() => ({}));
    out.disputeResolve = { status: r.status, disputeStatus: data.dispute?.status, onChain: data.onChain, error: data.error ?? null };
    console.log("resolve", JSON.stringify(out.disputeResolve).slice(0, 400));
  }

  const dash = (await a.call("/api/dashboard")).data;
  out.dashboardTotals = dash.totals;

  const path = "chain/evidence-api.json";
  const evidence = JSON.parse(readFileSync(path, "utf8"));
  evidence.expandedCycle = out;
  writeFileSync(path, JSON.stringify(evidence, null, 2) + "\n");
  console.log("evidence written", path);
}

main().catch((e) => { console.error(e); process.exit(1); });

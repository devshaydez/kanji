/**
 * Group-uploads live cycle against a running server:
 * rights refusal, PDF/EPUB/DOCX/text uploads, scanned PDF OCR,
 * group create/invite/join, two members own demo pledges, progress,
 * vouch, check-in from uploaded text, non-member denial,
 * report then owner remove denial.
 * Usage: BASE_URL=https://kanji-api-tau.vercel.app \
 *   SCANNED_PDF_FILE=/tmp/kanji-scanned.pdf npx tsx scripts/e2e-materials.ts
 * Writes chain/evidence-api.json materialsCycle.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function client() {
  let cookie = "";
  async function call(path: string, init?: RequestInit, ok: number[] = []) {
    const r = await fetch(`${BASE}${path}`, { ...init, headers: { cookie, ...(init?.headers as Record<string,string> | undefined) } });
    const set = r.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const data = await r.json().catch(() => ({}));
    if (!r.ok && !ok.includes(r.status))
      throw new Error(`${path} ${r.status}: ${JSON.stringify(data).slice(0, 500)}`);
    return { status: r.status, data };
  }
  const post = (path: string, body: unknown, ok: number[] = []) =>
    call(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }, ok);
  async function upload(filename: string, bytes: Uint8Array, rights: boolean) {
    const form = new FormData();
    form.set("file", new Blob([bytes as BlobPart]), filename);
    form.set("rightsConfirmation", String(rights));
    return call("/api/materials", { method: "POST", body: form }, [400]);
  }
  return { call, post, upload };
}

const STORY = `The Yeti Reading Club. Mara found the old library card inside her grandmother's coat pocket on the first morning of harmattan. The card had a mountain drawn on it in blue ink, and under the mountain someone had written: read together, climb together. Mara took the card to school and showed it to Tunde and Blessing. Tunde said the mountain looked like the hill behind the science block. Blessing said every camp on a mountain is a place to rest, tell the story so far, and check that nobody is climbing alone in the dark. That evening the three friends made a pledge. Each of them would read the same pages every day, and each would keep their own promise separate, so one person's hard week could never take away another person's share. When they finished a section, they would sit together and talk about what happened, why it happened, and what they thought of it. Mara wrote the rules on the back of the card. Read every page. Talk honestly. Vouch for a friend when you saw them climb, but never climb in their place. And when the book was finished, they would draw a small flag at the summit and give the unfinished shares to help other readers start. The next morning Mara read the first pages before breakfast, slowly, the way you walk when the path is new. Tunde read on the bus. Blessing read under the mango tree and underlined every sentence about courage. At camp that night they told the story back to each other, and nobody was left behind.`;

function zip(entries: { name: string; data: string; store?: boolean }[]): Uint8Array {
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  for (const e of entries) {
    const name = Buffer.from(e.name);
    const raw = Buffer.from(e.data);
    const method = e.store ? 0 : 8;
    const comp = e.store ? raw : deflateRawSync(raw);
    const crc = crc32(raw);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4);
    head.writeUInt16LE(method, 8); head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(comp.length, 18); head.writeUInt32LE(raw.length, 22);
    head.writeUInt16LE(name.length, 26);
    chunks.push(head, name, comp);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(method, 10); cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(raw.length, 24);
    cen.writeUInt16LE(name.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += 30 + name.length + comp.length;
  }
  const cenSize = central.reduce((a, b) => a + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cenSize, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, ...central, end]);
}

function textPdf(text: string): Uint8Array {
  const esc = text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const lines: string[] = [];
  let line = "";
  for (const w of esc.split(" ")) {
    if ((line + " " + w).length > 85) { lines.push(line); line = w; } else line = line ? line + " " + w : w;
  }
  if (line) lines.push(line);
  const stream = "BT /F1 11 Tf 50 780 Td 14 TL " + lines.map((l) => `(${l}) Tj T*`).join(" ") + " ET";
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) pdf += `${String(o).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

async function readPage(a: ReturnType<typeof client>, goalId: string, page: { page: number; words: number }) {
  const threshold = (page.words / 230) * 60 * 0.4;
  console.log(`reading page ${page.page}, threshold ${threshold.toFixed(1)}s`);
  await a.post("/api/sessions/heartbeat", { goalId, page: page.page, scrollEnd: true });
  const started = Date.now();
  while ((Date.now() - started) / 1000 < threshold + 1) {
    await sleep(4000);
    await a.post("/api/sessions/heartbeat", { goalId, page: page.page, scrollEnd: true, idleSeconds: 0 });
  }
  const done = await a.post("/api/sessions/heartbeat", { goalId, page: page.page, scrollEnd: true, action: "complete" });
  if (!done.data.result?.counted) throw new Error(`page not counted ${JSON.stringify(done.data)}`);
}

async function main() {
  const out: Record<string, unknown> = { at: new Date().toISOString(), base: BASE };
  const a = client(); const b = client(); const outsider = client();
  const health = (await a.call("/api/health")).data;
  out.health = { packageId: health.chain?.packageId, store: health.store };
  console.log("health", out.health);
  await a.post("/api/auth/demo", { name: "Group creator" });
  await b.post("/api/auth/demo", { name: "Class mate" });
  await outsider.post("/api/auth/demo", { name: "Outsider" });

  // Rights refusal first.
  const refused = await a.upload("club.txt", Buffer.from(STORY), false);
  out.rightsRefusal = { status: refused.status, error: refused.data.error };
  console.log("rights refusal", out.rightsRefusal);
  if (refused.status !== 400) throw new Error("upload without rights confirmation was not refused");

  const uploads: Record<string, unknown> = {};
  const txt = await a.upload("club.txt", Buffer.from(STORY), true);
  uploads.text = { status: txt.status, id: txt.data.material?.id, pages: txt.data.material?.totalPages, access: txt.data.material?.accessObjectId, digest: txt.data.material?.accessDigest };
  const pdf = await a.upload("club.pdf", textPdf(STORY), true);
  uploads.pdf = { status: pdf.status, id: pdf.data.material?.id, pages: pdf.data.material?.totalPages, words: pdf.data.material?.totalWords };
  const epub = await a.upload("club.epub", zip([
    { name: "mimetype", data: "application/epub+zip", store: true },
    { name: "META-INF/container.xml", data: `<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>` },
    { name: "OEBPS/content.opf", data: `<package><manifest><item id="c1" href="c1.xhtml"/></manifest><spine><itemref idref="c1"/></spine></package>` },
    { name: "OEBPS/c1.xhtml", data: `<html><body><h1>The Yeti Reading Club</h1><p>${STORY}</p></body></html>` },
  ]), true);
  uploads.epub = { status: epub.status, id: epub.data.material?.id, pages: epub.data.material?.totalPages, words: epub.data.material?.totalWords };
  const docx = await a.upload("club.docx", zip([
    { name: "[Content_Types].xml", data: `<Types/>` },
    { name: "word/document.xml", data: `<w:document xmlns:w="x"><w:body>${STORY.split(". ").map((s) => `<w:p><w:r><w:t>${s}.</w:t></w:r></w:p>`).join("")}</w:body></w:document>` },
  ]), true);
  uploads.docx = { status: docx.status, id: docx.data.material?.id, pages: docx.data.material?.totalPages, words: docx.data.material?.totalWords };
  if (process.env.SCANNED_PDF_FILE) {
    const scanned = await a.upload("club-scanned.pdf", readFileSync(process.env.SCANNED_PDF_FILE), true);
    uploads.scannedPdfOcr = { status: scanned.status, id: scanned.data.material?.id, ocr: scanned.data.material?.ocr, pages: scanned.data.material?.totalPages, words: scanned.data.material?.totalWords, error: scanned.data.error };
    console.log("scanned ocr", uploads.scannedPdfOcr);
  }
  out.uploads = uploads;
  console.log("uploads", JSON.stringify(uploads, null, 1));
  const materialId = txt.data.material.id;

  // Non-member cannot read pages.
  const denied = await outsider.call(`/api/materials/${materialId}/pages?from=1&count=1`, undefined, [404, 403]);
  out.nonMemberPagesStatus = denied.status;
  console.log("non-member pages", denied.status);

  // Group with material, schedule, pledge; invite; join.
  const group = (await a.post("/api/expeditions", {
    materialId, name: "Class climbers", pledgeDollars: 5,
    pagesPerSession: 1, days: ["Mon", "Wed", "Fri"],
    endDate: new Date(Date.now() + 14 * 86400_000).toISOString(), milestoneCount: 2,
  })).data;
  const expeditionId = group.expedition.id;
  const invite = (await a.post(`/api/expeditions/${expeditionId}/invite`, {})).data;
  const joined = (await b.post(`/api/expeditions/${expeditionId}/join`, { inviteCode: invite.invite.code })).data;
  out.group = { id: expeditionId, inviteStatus: invite.invite.status, members: joined.expedition.memberCount, materialAccessDigest: joined.materialAccessDigest };
  const matePages = await b.call(`/api/materials/${materialId}/pages?from=1&count=1`);
  out.memberPagesStatus = matePages.status;
  console.log("group", out.group, "member pages", matePages.status);

  // Each member locks their own demo pledge from group terms.
  const goalA = (await a.post("/api/goals", { expeditionId, demo: true, demoMinutes: 30 })).data;
  const goalB = (await b.post("/api/goals", { expeditionId, demo: true, demoMinutes: 30 })).data;
  out.goals = {
    creator: { id: goalA.goal.id, pledgeId: goalA.onChain?.pledgeId, digest: goalA.onChain?.digest, milestones: goalA.goal.milestones.length },
    mate: { id: goalB.goal.id, pledgeId: goalB.onChain?.pledgeId, digest: goalB.onChain?.digest },
    independentPledges: Boolean(goalA.onChain?.pledgeId && goalB.onChain?.pledgeId && goalA.onChain.pledgeId !== goalB.onChain.pledgeId),
  };
  console.log("goals", out.goals);

  // Creator reads milestone pages for real, vouch, check-in from upload.
  const pages = (await a.call(`/api/materials/${materialId}/pages?from=1&count=20`)).data.pages;
  const m0 = goalA.goal.milestones[0];
  for (const p of pages.filter((p: any) => p.page >= m0.startPage && p.page <= m0.endPage)) {
    await readPage(a, goalA.goal.id, p);
  }
  const vouch = (await b.post(`/api/expeditions/${expeditionId}/vouch`, { goalId: goalA.goal.id, milestoneIndex: 0, note: "Saw you climb" })).data;
  out.vouch = { count: vouch.vouchCount, milestoneStatus: vouch.milestoneStatus };
  const checkin = (await a.post("/api/checkins", { goalId: goalA.goal.id, milestoneIndex: 0 })).data;
  out.checkin = { mode: checkin.checkin.mode, questions: checkin.checkin.questions };
  console.log("checkin questions", checkin.checkin.questions);
  const excerpt = pages.map((p: any) => p.text).join(" ");
  const sentences = excerpt.split(/(?<=[.!?])\s+/).filter((s: string) => s.length > 50).slice(0, 6);
  let answerResult: any = null;
  for (let i = 0; i < 5; i++) {
    const answer = `From what I read: ${sentences[i % sentences.length]} ${sentences[(i + 2) % sentences.length]} That stayed with me because Mara, Tunde and Blessing each keep their own promise so nobody's hard week takes another person's share.`;
    const r = await a.post(`/api/checkins/${checkin.checkin.id}/answer`, { answer });
    if (r.data.nextQuestion) continue;
    answerResult = r.data;
    break;
  }
  out.checkinResult = {
    passed: answerResult?.passed, percent: answerResult?.percent,
    milestoneStatus: answerResult?.milestoneStatus, payoutState: answerResult?.payoutState,
    onChain: answerResult?.onChain,
  };
  console.log("checkin result", out.checkinResult);

  const progress = (await a.call(`/api/expeditions/${expeditionId}`)).data;
  out.progress = progress.progress;
  console.log("progress", JSON.stringify(progress.progress));

  // Report, then owner remove; member access closes.
  const report = (await b.post(`/api/materials/${materialId}/report`, { reason: "Checking the report route works" })).data;
  out.report = { id: report.report?.id, onChain: report.onChain };
  const removed = await a.call(`/api/materials/${materialId}`, { method: "DELETE" });
  out.ownerRemove = { status: removed.status, onChain: removed.data.onChain };
  const afterRemove = await b.call(`/api/materials/${materialId}/pages?from=1&count=1`, undefined, [404, 403, 410]);
  out.memberPagesAfterRemoveStatus = afterRemove.status;
  console.log("report/remove", out.report, out.ownerRemove, afterRemove.status);

  // Free demo slots.
  for (const [c, g] of [[a, goalA], [b, goalB]] as const) {
    const r = await c.post(`/api/goals/${g.goal.id}/cancel`, {}, [409]);
    console.log("cleanup cancel", r.status);
  }

  const evPath = "chain/evidence-api.json";
  const ev = JSON.parse(readFileSync(evPath, "utf8"));
  ev.materialsCycle = out;
  writeFileSync(evPath, JSON.stringify(ev, null, 2) + "\n");
  console.log("materialsCycle evidence saved");
}

main().catch((e) => { console.error(e); process.exit(1); });

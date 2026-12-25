/**
 * Uploads every curated book text to Walrus testnet (53 epochs) and writes
 * books-walrus.json with blobId and endEpoch per book. Public blob ids only.
 * Run: npm run upload-books
 * Books already present in books-walrus.json are skipped (FORCE=1 redoes
 * them). Each book is retried once on failure; failures are reported and
 * the rest still upload. Reading serves from Walrus when books-walrus.json
 * sits beside the app, or when BOOKS_WALRUS_JSON holds its contents.
 */
import { createHash } from "crypto";
import { readFile, writeFile } from "fs/promises";
import { BOOKS, LICENCE_NOTE, type BookMeta } from "../lib/books-data";
import { stripGutenberg, uploadToWalrus } from "../lib/books-text";

type Entry = { blobId: string; endEpoch?: number };
const OUT = "books-walrus.json";

async function loadExisting(): Promise<Record<string, Entry>> {
  try { return JSON.parse(await readFile(OUT, "utf8")) as Record<string, Entry>; }
  catch { return {}; }
}

async function fetchRaw(book: BookMeta): Promise<string> {
  const url = `https://www.gutenberg.org/files/${book.gutenbergId}/${book.gutenbergId}-0.txt`;
  const r = await fetch(url, {
    headers: { "user-agent": "Kanji reading app (public domain texts)" },
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) throw new Error(`Gutenberg fetch failed with status ${r.status}`);
  return r.text();
}

async function uploadOne(book: BookMeta): Promise<{ entry: Entry; bytes: number; sha256: string }> {
  const raw = await fetchRaw(book);
  const header = `${book.title} by ${book.author}\n${LICENCE_NOTE}\n\n`;
  const text = header + stripGutenberg(raw);
  const result = await uploadToWalrus(text);
  return {
    entry: { blobId: result.blobId, endEpoch: result.endEpoch },
    bytes: Buffer.byteLength(text),
    sha256: createHash("sha256").update(text).digest("hex"),
  };
}

async function main() {
  const out = await loadExisting();
  const force = process.env.FORCE === "1";
  const failures: { id: string; error: string }[] = [];
  let spotCheck: { id: string; blobId: string; bytes: number; sha256: string } | null = null;
  for (const book of BOOKS) {
    if (!force && out[book.id]?.blobId) {
      console.log(book.id, "already uploaded", out[book.id].blobId, out[book.id].endEpoch ?? "");
      continue;
    }
    let lastError = "";
    let done = false;
    for (let attempt = 1; attempt <= 2 && !done; attempt++) {
      try {
        const { entry, bytes, sha256 } = await uploadOne(book);
        out[book.id] = entry;
        await writeFile(OUT, JSON.stringify(out, null, 2) + "\n");
        console.log(book.id, entry.blobId, entry.endEpoch ?? "", `${bytes} bytes`, attempt > 1 ? "(retry)" : "");
        if (!spotCheck) spotCheck = { id: book.id, blobId: entry.blobId, bytes, sha256 };
        done = true;
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
        console.log(book.id, `attempt ${attempt} failed:`, lastError);
      }
    }
    if (!done) failures.push({ id: book.id, error: lastError });
  }
  const uploaded = BOOKS.filter((b) => out[b.id]?.blobId).length;
  console.log(`books on Walrus: ${uploaded}/${BOOKS.length}`);
  if (failures.length) console.log("failures:", JSON.stringify(failures));
  if (spotCheck) {
    const agg = process.env.WALRUS_AGGREGATOR_URL || "https://aggregator.walrus-testnet.walrus.space";
    const r = await fetch(`${agg}/v1/blobs/${spotCheck.blobId}`, { signal: AbortSignal.timeout(60000) });
    const buf = Buffer.from(await r.arrayBuffer());
    const sha = createHash("sha256").update(buf).digest("hex");
    console.log(
      "readback spot-check", spotCheck.id, spotCheck.blobId,
      "status", r.status, "bytes", buf.length, "expected", spotCheck.bytes,
      "sha256 match", sha === spotCheck.sha256,
    );
    if (!r.ok || sha !== spotCheck.sha256) process.exitCode = 2;
  }
  if (failures.length) process.exitCode = 1;
}
main().catch((e) => { console.error(e); process.exit(1); });

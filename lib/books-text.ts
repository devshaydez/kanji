import { readFile } from "fs/promises";
import path from "path";
import { bookById, type BookMeta } from "./books-data";
import { WORDS_PER_PAGE } from "./rules";
export interface BookText { pages: string[]; source: string; licence: string }
const cache = new Map<string, BookText>();
export function stripGutenberg(raw: string): string {
  let text = raw.replace(/\r\n/g, "\n");
  const start = text.search(/\*\*\* START OF (THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
  if (start >= 0) text = text.slice(text.indexOf("\n", start) + 1);
  const end = text.search(/\*\*\* END OF (THE|THIS) PROJECT GUTENBERG EBOOK/i);
  if (end >= 0) text = text.slice(0, end);
  return text.trim();
}

/** First story line per book. Display/reading starts here; stored copy unchanged. */
export const STORY_START: Record<string, string> = {'pride-and-prejudice': 'It is a truth universally acknowledged', 'alice': 'Alice was beginning to get very tired', 'frankenstein': 'You will rejoice to hear that no disaster', 'sherlock': 'To Sherlock Holmes she is always', 'dracula': '3 May. Bistritz', 'great-expectations': 'My father’s family name being Pirrip', 'moby-dick': 'Call me Ishmael', 'treasure-island': 'Squire Trelawney, Dr. Livesey', 'jane-eyre': 'There was no possibility of taking a walk that day', 'time-machine': 'The Time Traveller .for so it will be convenient', 'war-of-the-worlds': 'No one would have believed in the last years', 'meditations': 'grandfather Verus I have learned', 'art-of-war': 'Sun Tz. said.{0,3}The art of war', 'picture-of-dorian-gray': 'The studio was filled with the rich odour of roses', 'heart-of-darkness': 'The Nellie, a cruising yawl', 'yellow-wallpaper': 'It is very seldom that mere ordinary people', 'metamorphosis': 'One morning, when Gregor Samsa woke', 'siddhartha': 'In the shade of the house, in the sunshine of the riverbank'};
/**
 * Strip licence/title/edition/contents/preface front matter so page 1
 * and the preview start at the actual story. Falls back to removing
 * illustration tags and the stored licence header when no anchor hits.
 */
export function stripFrontMatter(text: string, bookId = ""): string {
  let out = text.replace(/\[Illustration[^\]]*\]/gi, " ");
  const anchor = STORY_START[bookId];
  if (anchor) {
    const m = out.match(new RegExp(anchor, "i"));
    if (m?.index !== undefined) {
      const before = out.slice(Math.max(0, m.index - 160), m.index);
      const cut = Math.max(before.lastIndexOf(". "), before.lastIndexOf("BOOK "), before.lastIndexOf("Chapter "));
      const start = cut >= 0 && m.index - (before.length - cut) > 0 && /^[a-z]/.test(out[m.index]) ? m.index - before.length + cut + 2 : m.index;
      return out.slice(start).trim();
    }
  }
  out = out.replace(/^.*?not affiliated with it\.\s*/is, "");
  return out.trim();
}

export function paginate(text: string, wordsPerPage = WORDS_PER_PAGE): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const pages: string[] = [];
  for (let i = 0; i < words.length; i += wordsPerPage) pages.push(words.slice(i, i + wordsPerPage).join(" "));
  return pages.length ? pages : [""];
}
export async function walrusMap(): Promise<Record<string, { blobId: string; endEpoch?: number }>> {
  if (process.env.BOOKS_WALRUS_JSON) { try { return JSON.parse(process.env.BOOKS_WALRUS_JSON); } catch { return {}; } }
  for (const rel of ["books-walrus.json", path.join("data", "books-walrus.json")]) {
    try { return JSON.parse(await readFile(path.join(process.cwd(), rel), "utf8")); } catch { /* try next */ }
  }
  return {};
}
export async function fetchBookText(book: BookMeta): Promise<BookText> {
  const hit = cache.get(book.id);
  if (hit) return hit;
  const map = await walrusMap();
  const entry = map[book.id];
  let raw = ""; let source = "";
  if (entry?.blobId) {
    const agg = process.env.WALRUS_AGGREGATOR_URL || "https://aggregator.walrus-testnet.walrus.space";
    const r = await fetch(`${agg}/v1/blobs/${entry.blobId}`, { signal: AbortSignal.timeout(20000) });
    if (r.ok) { raw = await r.text(); source = `walrus:${entry.blobId}`; }
  }
  if (!raw) {
    const url = `https://www.gutenberg.org/files/${book.gutenbergId}/${book.gutenbergId}-0.txt`;
    const r = await fetch(url, { headers: { "user-agent": "Kanji reading app (public domain texts)" }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`Could not fetch the book text (status ${r.status}). Try again shortly.`);
    raw = await r.text();
    source = entry?.blobId ? "gutenberg (stored copy was unavailable)" : "gutenberg";
  }
  const licence = "Public domain. Source text: Project Gutenberg, licence header kept in the stored copy.";
  const result = { pages: paginate(stripFrontMatter(stripGutenberg(raw), book.id)), source, licence };
  cache.set(book.id, result);
  return result;
}
export async function uploadToWalrus(bytes: Uint8Array | string): Promise<{ blobId: string; endEpoch?: number; raw: unknown }> {
  const pub = process.env.WALRUS_PUBLISHER_URL || "https://publisher.walrus-testnet.walrus.space";
  const r = await fetch(`${pub}/v1/blobs?epochs=53`, { method: "PUT", body: bytes as BodyInit, signal: AbortSignal.timeout(120000) });
  const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new Error(`Storage upload failed with status ${r.status}`);
  const created = (data.newlyCreated ?? data.alreadyCertified) as Record<string, unknown> | undefined;
  const blobObject = (created?.blobObject ?? created) as Record<string, unknown> | undefined;
  const blobId = String(blobObject?.blobId ?? created?.blobId ?? "");
  if (!blobId) throw new Error("Storage upload returned no blob id");
  return { blobId, endEpoch: typeof blobObject?.storage === "object" ? Number((blobObject.storage as Record<string, unknown>).endEpoch) || undefined : undefined, raw: data };
}
export { bookById };

export const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;
/**
 * Server-side word count for one page of the actual book text.
 * The reading timer derives its threshold from this, never from a
 * client-sent word count. Returns null when the page does not exist.
 */
export async function pageWordCount(book: BookMeta, page: number): Promise<{ words: number; totalPages: number } | null> {
  const text = await fetchBookText(book);
  if (!Number.isInteger(page) || page < 1 || page > text.pages.length) return null;
  return { words: countWords(text.pages[page - 1]), totalPages: text.pages.length };
}

/** Fetch a Walrus blob, retrying while a fresh upload propagates. */
export async function fetchWalrusBlob(blobId: string, attempts = 6): Promise<Uint8Array> {
  const agg = process.env.WALRUS_AGGREGATOR_URL || "https://aggregator.walrus-testnet.walrus.space";
  let lastStatus = 0;
  for (let i = 0; i < attempts; i++) {
    const r = await fetch(`${agg}/v1/blobs/${blobId}`, { signal: AbortSignal.timeout(30000) });
    if (r.ok) return new Uint8Array(await r.arrayBuffer());
    lastStatus = r.status;
    if (r.status !== 404) break;
    await new Promise((res) => setTimeout(res, 5000));
  }
  throw new Error(`Stored blob could not be fetched (status ${lastStatus})`);
}

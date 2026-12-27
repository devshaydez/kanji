import type { Book as ApiBook } from "@/client/index";

/**
 * Supplied visual metadata only: covers, spine colours and the short
 * about lines from Shay's prototype/zip. The API catalogue is
 * authoritative for which books exist, their ids, lengths and blurbs;
 * this file never invents a book the API does not list.
 */
export type Book = {
  slug: string; // API book id, used in /books/[slug]
  title: string;
  author: string;
  theme: string;
  pages: number; // approximate, from the API
  minutes: number; // approximate reading time, from the API
  about: string;
  cover: string;
  spine: string;
};

export const logo = "/assets/img-04-905d8dd2.webp";
export const hero = "/assets/img-03-a7359434.jpg";
export const mountain = "/assets/img-11-41b46516.jpg";

/** Zip slug -> API book id. Old zip links keep working via these aliases. */
export const BOOK_ALIASES: Record<string, string> = {
  "alices-adventures-in-wonderland": "alice",
  "the-art-of-war": "art-of-war",
  "the-adventures-of-sherlock-holmes": "sherlock",
  "the-time-machine": "time-machine",
  "the-war-of-the-worlds": "war-of-the-worlds",
};
export const resolveBookSlug = (slug: string) => BOOK_ALIASES[slug] ?? slug;

/** Supplied covers/spines by API id. API books without a supplied cover
 *  use the supplied mountain art; no new artwork is introduced. */
const ART: Record<string, { cover: string; spine: string }> = {
  alice: { cover: "/assets/img-05-0c0ec4a1.jpg", spine: "#3f7d3a" },
  "pride-and-prejudice": { cover: "/assets/img-06-f7e372ce.jpg", spine: "#8a7440" },
  frankenstein: { cover: "/assets/img-07-9e0f4280.jpg", spine: "#a3342c" },
  "art-of-war": { cover: "/assets/img-08-4b14fc1b.jpg", spine: "#2d5f78" },
  sherlock: { cover: "/assets/img-09-71e02008.jpg", spine: "#6e2a1c" },
  meditations: { cover: "/assets/img-10-81f9ceae.jpg", spine: "#b98a3a" },
  dracula: { cover: "/assets/img-12-f00fe33a.jpg", spine: "#4b3f8f" },
  "treasure-island": { cover: "/assets/img-13-fe62b5e3.jpg", spine: "#4b3f8f" },
  "time-machine": { cover: "/assets/img-14-612b0ac0.jpg", spine: "#4b3f8f" },
  "war-of-the-worlds": { cover: "/assets/img-22-2eb6c609.jpg", spine: "#8a2f2f" },
};
const SPINES = ["#3f7d3a", "#8a7440", "#a3342c", "#2d5f78", "#6e2a1c", "#b98a3a", "#4b3f8f", "#2f5d50"];

export function mergeBook(b: ApiBook, index = 0): Book {
  const art = ART[b.id];
  const words = Number.isFinite(b.approxWords) && b.approxWords > 0 ? b.approxWords : 0;
  const pages = Number.isFinite(b.approxPages) && b.approxPages > 0 ? Math.round(b.approxPages) : words ? Math.ceil(words / 450) : 0;
  const minutes = Number.isFinite(b.approxMinutes) && b.approxMinutes > 0 ? Math.round(b.approxMinutes) : words ? Math.round(words / 230) : 0;
  return {
    slug: b.id,
    title: b.title,
    author: b.author,
    theme: b.category,
    pages,
    minutes,
    about: b.blurb,
    cover: art?.cover ?? mountain,
    spine: art?.spine ?? SPINES[index % SPINES.length],
  };
}
export const coverFor = (bookId: string) => ART[bookId]?.cover ?? mountain;

/**
 * First-paint catalogue for the landing row only, mirroring the API ids
 * so links are correct before /api/books answers. Replaced by the live
 * API list as soon as it loads; never used for money, goals or reading.
 */
export const landingBooks: Book[] = [
  ["alice", "Alice’s Adventures in Wonderland", "Lewis Carroll"],
  ["pride-and-prejudice", "Pride and Prejudice", "Jane Austen"],
  ["frankenstein", "Frankenstein", "Mary Shelley"],
  ["art-of-war", "The Art of War", "Sun Tzu"],
  ["sherlock", "The Adventures of Sherlock Holmes", "Arthur Conan Doyle"],
  ["meditations", "Meditations", "Marcus Aurelius"],
  ["dracula", "Dracula", "Bram Stoker"],
  ["treasure-island", "Treasure Island", "R. L. Stevenson"],
  ["time-machine", "The Time Machine", "H. G. Wells"],
  ["war-of-the-worlds", "The War of the Worlds", "H. G. Wells"],
].map(([slug, title, author], i) => ({
  slug, title, author, theme: "", pages: 0, minutes: 0, about: "",
  cover: ART[slug].cover, spine: ART[slug].spine ?? SPINES[i % SPINES.length],
}));

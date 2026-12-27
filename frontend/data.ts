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

export const logo = "/assets/logo-yeti.webp";
export const hero = "/assets/img-03-a7359434.jpg";
export const mountain = "/assets/mountain-lantern.webp";

/** Zip slug -> API book id. Old zip links keep working via these aliases. */
export const BOOK_ALIASES: Record<string, string> = {
  "alices-adventures-in-wonderland": "alice",
  "the-art-of-war": "art-of-war",
  "the-adventures-of-sherlock-holmes": "sherlock",
  "the-time-machine": "time-machine",
  "the-war-of-the-worlds": "war-of-the-worlds",
};
export const resolveBookSlug = (slug: string) => BOOK_ALIASES[slug] ?? slug;

/** Covers/spines by API id: ten supplied with Shay's design, the other
 *  eight are each book's own public-domain Project Gutenberg cover.
 *  Every catalogue book has its own cover; the mountain art is never a
 *  book cover. */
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
  "great-expectations": { cover: "/assets/cover-great-expectations.jpg", spine: "#3a3a3a" },
  "moby-dick": { cover: "/assets/cover-moby-dick.jpg", spine: "#1c2a3a" },
  "jane-eyre": { cover: "/assets/cover-jane-eyre.jpg", spine: "#7a1f2b" },
  "picture-of-dorian-gray": { cover: "/assets/cover-picture-of-dorian-gray.jpg", spine: "#2f5d50" },
  "heart-of-darkness": { cover: "/assets/cover-heart-of-darkness.jpg", spine: "#4a5d23" },
  "yellow-wallpaper": { cover: "/assets/cover-yellow-wallpaper.jpg", spine: "#b8860b" },
  metamorphosis: { cover: "/assets/cover-metamorphosis.jpg", spine: "#555555" },
  siddhartha: { cover: "/assets/cover-siddhartha.jpg", spine: "#5b7a99" },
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
    cover: art?.cover ?? logo,
    spine: art?.spine ?? SPINES[index % SPINES.length],
  };
}
export const coverFor = (bookId: string) => ART[bookId]?.cover ?? logo;

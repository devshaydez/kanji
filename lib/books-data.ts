export interface BookMeta { id: string; gutenbergId: number; title: string; author: string; category: string; approxWords: number; blurb: string }
export const LICENCE_NOTE = "Public domain text from Project Gutenberg. The Project Gutenberg licence header is kept with the source text. Project Gutenberg is a trademark of the Project Gutenberg Literary Archive Foundation; Kanji is not affiliated with it.";
const b = (id: string, gutenbergId: number, title: string, author: string, category: string, approxWords: number, blurb: string): BookMeta => ({ id, gutenbergId, title, author, category, approxWords, blurb });
export const BOOKS: BookMeta[] = [
  b("pride-and-prejudice", 1342, "Pride and Prejudice", "Jane Austen", "Classic fiction", 122000, "Manners, money and misjudgement in Austen's sharpest comedy."),
  b("alice", 11, "Alice's Adventures in Wonderland", "Lewis Carroll", "Fantasy", 26500, "A short, strange trip down the rabbit hole."),
  b("frankenstein", 84, "Frankenstein", "Mary Shelley", "Gothic", 75000, "A maker, his creature, and who owes whom."),
  b("sherlock", 1661, "The Adventures of Sherlock Holmes", "Arthur Conan Doyle", "Mystery", 105000, "Twelve cases, one very observant detective."),
  b("dracula", 345, "Dracula", "Bram Stoker", "Gothic", 160000, "Told in letters and diaries, still genuinely eerie."),
  b("great-expectations", 1400, "Great Expectations", "Charles Dickens", "Classic fiction", 183000, "Pip, Miss Havisham, and a fortune with strings."),
  b("moby-dick", 2701, "Moby Dick", "Herman Melville", "Adventure", 209000, "The big one. A whale, a captain, an obsession."),
  b("treasure-island", 120, "Treasure Island", "Robert Louis Stevenson", "Adventure", 67000, "Maps, mutiny and Long John Silver."),
  b("jane-eyre", 1260, "Jane Eyre", "Charlotte Bronte", "Classic fiction", 185000, "A governess who refuses to shrink."),
  b("time-machine", 35, "The Time Machine", "H. G. Wells", "Science fiction", 32000, "A short founding text of science fiction."),
  b("war-of-the-worlds", 36, "The War of the Worlds", "H. G. Wells", "Science fiction", 60000, "Martians land in Surrey. It goes badly."),
  b("meditations", 2680, "Meditations", "Marcus Aurelius", "Philosophy", 40000, "A Roman emperor's private notes on staying steady."),
  b("art-of-war", 132, "The Art of War", "Sun Tzu", "Philosophy", 12000, "Very short. Strategy that outlived its battlefield."),
  b("picture-of-dorian-gray", 174, "The Picture of Dorian Gray", "Oscar Wilde", "Classic fiction", 78000, "Beauty, vanity and a portrait that pays the bill."),
  b("heart-of-darkness", 219, "Heart of Darkness", "Joseph Conrad", "Classic fiction", 38000, "A river journey into colonial horror."),
  b("yellow-wallpaper", 1952, "The Yellow Wallpaper", "Charlotte Perkins Gilman", "Short fiction", 6000, "A tiny, devastating story. A good first goal."),
  b("metamorphosis", 5200, "The Metamorphosis", "Franz Kafka", "Short fiction", 22000, "Gregor Samsa wakes up changed. Short and unforgettable."),
  b("siddhartha", 2500, "Siddhartha", "Hermann Hesse", "Philosophy", 42000, "A search for meaning along a river."),
];
export const bookById = (id: string) => BOOKS.find((x) => x.id === id);
export const estPages = (book: BookMeta) => Math.max(1, Math.ceil(book.approxWords / 450));
export const estMinutes = (book: BookMeta) => Math.round(book.approxWords / 230);
/** Catalogue shape every book endpoint returns, so lengths never go missing. */
export const publicBook = (book: BookMeta) => ({ ...book, approxPages: estPages(book), approxMinutes: estMinutes(book), wordCountLabel: "approximate" });

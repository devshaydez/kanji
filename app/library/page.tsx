"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import Guide from "@/components/Guide";
import BookCover from "@/components/BookCover";
import { api, errText } from "@/frontend/api";
import { mergeBook, type Book } from "@/frontend/data";
import { useMe } from "@/frontend/session";
import { bookLengthShort } from "@/frontend/format";

export default function Library() {
  const me = useMe();
  const [books, setBooks] = useState<Book[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [licence, setLicence] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState("All");
  const [maxUploadBytes, setMaxUploadBytes] = useState<number | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      api.books(query || undefined, theme === "All" ? undefined : theme)
        .then((r) => { setBooks(r.books.map(mergeBook)); setCategories(r.categories); setLicence(r.licenceNote); setError(""); })
        .catch((e) => setError(errText(e, "The library could not be loaded.")));
    }, query ? 250 : 0);
    return () => clearTimeout(t);
  }, [query, theme]);
  useEffect(() => {
    if (!me) return;
    api.materials().then((r) => setMaxUploadBytes(r.maxUploadBytes)).catch(() => {});
  }, [me?.user.id]);
  const active = me?.goals.find((g) => g.status === "active");
  return (
    <AppShell>
      <h3>Library</h3><Guide>Pick a trail. I’ll bring the lantern.</Guide>
      <div className="acts upbar"><Link className="go" href="/materials">Upload your book <i>↑</i></Link><span id="upmsg">PDF, EPUB, DOCX or text{maxUploadBytes ? `, up to ${Math.floor(maxUploadBytes / 1024 / 1024)}MB` : ""}. Scanned PDFs are read with text recognition.</span></div>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by title or author" aria-label="Search books" />
      <div className="chips">
        {["All", ...categories].map((t) => <button key={t} aria-pressed={t === theme} onClick={() => setTheme(t)}>{t}</button>)}
      </div>
      <h4>Continue reading</h4>
      <p>{active
        ? <Link href={active.materialId ? "/materials" : `/books/${active.bookId}/read?goal=${active.id}`}>{active.bookTitle} →</Link>
        : "Nothing started yet. Pick a book below."}</p>
      <h4>Books</h4>
      {error ? <p role="alert">{error}</p> : books === null ? <p>Loading the shelves…</p> : (<>
        <div className="books">
          {books.map((b) => (
            <Link className="book" key={b.slug} href={`/books/${b.slug}`}>
              <BookCover book={b} />
              <small><b>{b.title}</b><br />{b.author}{bookLengthShort(b.pages, b.minutes) && <><br />{bookLengthShort(b.pages, b.minutes)}</>}</small>
            </Link>
          ))}
        </div>
        {books.length === 0 && <p>No books match. Try another title, author or category.</p>}
      </>)}
      {licence && <footer className="licence-note"><small>{licence}</small></footer>}
    </AppShell>
  );
}

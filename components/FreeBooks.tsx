"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import BookCover from "@/components/BookCover";
import { api, errText } from "@/frontend/api";
import { mergeBook, type Book } from "@/frontend/data";

/** Landing book row, straight from the live catalogue. */
export default function FreeBooks() {
  const [books, setBooks] = useState<Book[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.books()
      .then((r) => setBooks(r.books.map(mergeBook)))
      .catch((e) => setError(errText(e, "The library could not be loaded just now.")));
  }, []);
  return (
    <section className="money">
      <h2>Free books</h2>
      <p>{books ? `${books.length} free books to read before you sign in.` : "Have a look before you sign in."}</p>
      {error && <p role="alert">{error}</p>}
      {books === null && !error && <p>Loading the library…</p>}
      <div className="books" id="row">
        {(books ?? []).map((b) => (
          <Link className="book" href={`/books/${b.slug}`} key={b.slug}>
            <BookCover book={b} />
            <small>{b.author}</small>
          </Link>
        ))}
      </div>
    </section>
  );
}

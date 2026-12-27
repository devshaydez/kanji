"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import BookCover from "@/components/BookCover";
import { api } from "@/frontend/api";
import { landingBooks, mergeBook, type Book } from "@/frontend/data";

export default function FreeBooks() {
  const [books, setBooks] = useState<Book[]>(landingBooks);
  useEffect(() => {
    api.books().then((r) => setBooks(r.books.map(mergeBook))).catch(() => {});
  }, []);
  return (
    <section className="money">
      <h2>Free books</h2>
      <p>Have a look before you sign in.</p>
      <div className="books" id="row">
        {books.map((b) => (
          <Link className="book" href={`/books/${b.slug}`} key={b.slug}>
            <BookCover book={b} />
            <small>{b.author}</small>
          </Link>
        ))}
      </div>
    </section>
  );
}

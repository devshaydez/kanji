"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/frontend/api";
import { landingBooks, mergeBook, type Book } from "@/frontend/data";

/** Value is the API book id. */
export default function BookPicker({ value, onChange }: { value: string; onChange: (bookId: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [books, setBooks] = useState<Book[]>(landingBooks);
  useEffect(() => { api.books().then((r) => setBooks(r.books.map(mergeBook))).catch(() => {}); }, []);
  const book = books.find((b) => b.slug === value) ?? books[0];
  const row = (b: Book) => (<><img src={b.cover} alt="" /><span><b>{b.title}</b>{b.author}</span></>);
  return (
    <>
      <button className="pick" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>{row(book)}<i>Change</i></button>
      <dialog id="pk" ref={dialog} aria-label="Choose a book" onClick={(e) => e.target === dialog.current && dialog.current.close()}>
        <div id="pkb">
          <header><h3>Choose a book</h3><button aria-label="Close" onClick={() => dialog.current?.close()}>✕</button></header>
          <div className="list">{books.map((b) => <button key={b.slug} aria-pressed={b.slug === value} onClick={() => { onChange(b.slug); dialog.current?.close(); }}>{row(b)}</button>)}</div>
        </div>
      </dialog>
    </>
  );
}

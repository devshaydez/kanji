"use client";
import { useEffect, useRef, useState } from "react";
import { api, errText } from "@/frontend/api";
import { mergeBook, type Book } from "@/frontend/data";

/** Value is the API book id. The list is the live catalogue only. */
export default function BookPicker({ value, onChange }: { value: string; onChange: (bookId: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [books, setBooks] = useState<Book[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.books()
      .then((r) => {
        const live = r.books.map(mergeBook);
        setBooks(live);
        if (live.length && !live.some((b) => b.slug === value)) onChange(live[0].slug);
      })
      .catch((e) => setError(errText(e, "The library could not be loaded just now.")));
    // Load once; value changes come from this picker itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const book = books?.find((b) => b.slug === value) ?? books?.[0];
  const row = (b: Book) => (<><img src={b.cover} alt="" /><span><b>{b.title}</b>{b.author}</span></>);
  return (
    <>
      <button className="pick" aria-haspopup="dialog" disabled={!book} onClick={() => dialog.current?.showModal()}>
        {book ? row(book) : <span><b>{error || "Loading books…"}</b></span>}<i>Change</i>
      </button>
      <dialog id="pk" ref={dialog} aria-label="Choose a book" onClick={(e) => e.target === dialog.current && dialog.current.close()}>
        <div id="pkb">
          <header><h3>Choose a book</h3><button aria-label="Close" onClick={() => dialog.current?.close()}>✕</button></header>
          {error && <p role="alert">{error}</p>}
          <div className="list">{(books ?? []).map((b) => <button key={b.slug} aria-pressed={b.slug === value} onClick={() => { onChange(b.slug); dialog.current?.close(); }}>{row(b)}</button>)}</div>
        </div>
      </dialog>
    </>
  );
}

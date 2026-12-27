"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import BookCover from "@/components/BookCover";
import { api, errText, type Goal } from "@/frontend/api";
import { mergeBook, type Book } from "@/frontend/data";
import { bookLengthLabel, countLabel, previewText, sourceLabel } from "@/frontend/format";
import { returnTo, useMe, useSigned } from "@/frontend/session";

export default function BookView({ slug }: { slug: string }) {
  const signed = useSigned();
  const me = useMe();
  const spin = useRef<number | null>(null);
  const turn = useRef(22);
  const [book, setBook] = useState<Book | null>(null);
  const [preview, setPreview] = useState("");
  const [source, setSource] = useState("");
  const [licence, setLicence] = useState("");
  const [totalPages, setTotalPages] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    api.bookPages(slug, 1, 1).then((r) => {
      setBook(mergeBook(r.book));
      setTotalPages(r.totalPages);
      setSource(r.source);
      setLicence(r.licence);
      const merged = mergeBook(r.book);
      setPreview(previewText(r.pages[0]?.text ?? "", merged.title, merged.author));
    }).catch((e) => setError(errText(e, "This book could not be loaded.")));
  }, [slug]);
  const goal: Goal | undefined = me?.goals.find((g) => g.bookId === slug && g.status === "active");
  return (
    <AppShell open>
      <Link href={signed ? "/library" : "/"}>{signed ? "Back to library" : "← Back"}</Link>
      {error ? <p role="alert">{error}</p> : !book ? <p>Opening the book…</p> : (
      <div className="one">
        <div className="book" style={{ touchAction: "none", cursor: "grab" }}
          onPointerDown={(e) => { spin.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { if (spin.current === null) return; turn.current += (e.clientX - spin.current) * 0.9; spin.current = e.clientX; e.currentTarget.querySelector<HTMLElement>(".b3")?.style.setProperty("--y", `${turn.current}deg`); }}
          onPointerUp={() => { spin.current = null; }}><BookCover book={book} /></div>
        <div>
          <h3>{book.title}</h3>
          <p>{book.author} · {book.theme}</p>
          <p>{book.about}</p>
          {bookLengthLabel(totalPages || book.pages, book.minutes) && <p>{bookLengthLabel(totalPages || book.pages, book.minutes)}</p>}
          {countLabel(totalPages, "reading page") && <p>{countLabel(totalPages, "reading page")} here.{sourceLabel(source) ? ` ${sourceLabel(source)}` : ""}</p>}
          <h4>Preview</h4>
          <blockquote>{preview || "Open the book to read its first page."}</blockquote>
          <div className="acts">
            {goal ? (
              <Link className="go" href={`/books/${book.slug}/read?goal=${goal.id}`}>Continue reading <i>→</i></Link>
            ) : (
              <Link className="go" href={signed ? `/books/${book.slug}/goal` : "/signin"} onClick={() => { if (!signed) returnTo(`/books/${book.slug}/goal`); }}>Set a goal <i>→</i></Link>
            )}
            <Link href={`/books/${book.slug}/read`}>Read without pledge</Link>
          </div>
          <p>Test money is fake. It has no real value.</p>
          {licence && <footer className="licence-note"><small>{licence}</small></footer>}
        </div>
      </div>)}
    </AppShell>
  );
}

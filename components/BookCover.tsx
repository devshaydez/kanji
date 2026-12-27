import type { CSSProperties } from "react";
import type { Book } from "@/frontend/data";

export default function BookCover({ book }: { book: Book }) {
  return (
    <span className="b3" style={{ "--c": book.spine } as CSSProperties}>
      <i className="bk" /><i className="pg" /><i className="tp" /><i className="sp">{book.title}</i>
      <img src={book.cover} alt={`Cover of ${book.title}`} loading="lazy" />
    </span>
  );
}

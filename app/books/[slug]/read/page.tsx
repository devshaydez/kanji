"use client";
import { Suspense, use, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Reader from "@/components/Reader";
import { api, errText } from "@/frontend/api";
import { mergeBook, resolveBookSlug, type Book } from "@/frontend/data";

function ReadInner({ slug }: { slug: string }) {
  const resolved = resolveBookSlug(slug);
  const router = useRouter();
  const search = useSearchParams();
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { if (resolved !== slug) router.replace(`/books/${resolved}/read`); }, [resolved, slug, router]);
  useEffect(() => {
    api.bookPages(resolved, 1, 1).then((r) => setBook(mergeBook(r.book)))
      .catch((e) => setError(errText(e, "This book could not be loaded.")));
  }, [resolved]);
  if (error) return <main className="signpage"><p role="alert">{error}</p></main>;
  if (!book) return <main className="signpage"><p>Opening your book…</p></main>;
  return <Reader book={book} goalId={search.get("goal") ?? undefined} />;
}

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  return <Suspense fallback={<main className="signpage"><p>Opening your book…</p></main>}><ReadInner slug={slug} /></Suspense>;
}

"use client";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import GoalFlow from "@/components/GoalFlow";
import { api, errText } from "@/frontend/api";
import { mergeBook, resolveBookSlug, type Book } from "@/frontend/data";

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const resolved = resolveBookSlug(slug);
  const router = useRouter();
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { if (resolved !== slug) router.replace(`/books/${resolved}/goal`); }, [resolved, slug, router]);
  useEffect(() => {
    api.books().then((r) => {
      const found = r.books.find((b) => b.id === resolved);
      if (found) setBook(mergeBook(found));
      else setError("That book is not in the library.");
    }).catch((e) => setError(errText(e, "That book could not be loaded.")));
  }, [resolved]);
  if (error) return <AppShell showLogo><p role="alert">{error}</p></AppShell>;
  if (!book) return <AppShell showLogo><p>Opening the book…</p></AppShell>;
  return <GoalFlow book={book} />;
}

import { redirect } from "next/navigation";
import BookView from "@/components/BookView";
import { resolveBookSlug } from "@/frontend/data";

export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const resolved = resolveBookSlug(slug);
  if (resolved !== slug) redirect(`/books/${resolved}`);
  return <BookView slug={resolved} />;
}

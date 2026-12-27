"use client";
import Link from "next/link";

export default function ErrorScreen({ reset }: { reset: () => void }) {
  return (
    <main className="signpage"><div className="gate">
      <h3>Something went wrong</h3>
      <p>Try that again, or reload the page.</p>
      <button className="go" onClick={reset}>Try again <i>→</i></button>
      <Link href="/">Back to the landing page</Link>
    </div></main>
  );
}

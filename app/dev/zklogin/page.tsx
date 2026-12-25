import { notFound } from "next/navigation";
import Harness from "./harness";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Dev-only zkLogin proof harness, unstyled on purpose. Gated by the
 * KANJI_ZKLOGIN_HARNESS env flag; without it this route 404s. It only
 * proves the live Google sign-in leg (Enoki popup, zkLogin signature,
 * session). Product screens are supplied separately. Remove after the
 * proof is recorded and unset the flag.
 */
export default function Page() {
  if (process.env.KANJI_ZKLOGIN_HARNESS !== "1") notFound();
  return (
    <main>
      <h1>Kanji zkLogin dev harness</h1>
      <p>
        Dev only, not the product. Connect with Google, then finish sign-in.
        Only status codes, address and user fields are shown.
      </p>
      <Harness />
    </main>
  );
}

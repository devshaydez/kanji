import Link from "next/link";
import { logo } from "@/frontend/data";

export default function NotFound() {
  return (
    <main className="signpage"><div className="gate">
      <img src={logo} alt="" />
      <h3>That trail does not exist</h3>
      <p>The page you asked for is not here.</p>
      <Link className="go" href="/library">Open the library <i>→</i></Link>
      <Link href="/">Back to the landing page</Link>
    </div></main>
  );
}

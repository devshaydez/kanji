"use client";
import Link from "next/link";
import { hero, logo } from "@/frontend/data";
import { useSigned } from "@/frontend/session";

export default function Closing() {
  const signed = useSigned();
  return (
    <>
      <section className="money end" style={{ backgroundImage: `linear-gradient(#2a1650,#2a165033 45%,#120a2ee6),url(${hero})` }}>
        <h2>How will you read?</h2>
        <div className="paths">
          <div><h3>On your own</h3><p>Pick a book, pledge and climb.</p><Link className="go" id="start2" href={signed ? "/dashboard" : "/signin"}>Get started <i aria-hidden="true">→</i></Link></div>
          <div><h3>With classmates</h3><p>Upload your material, read with your classmates, keep each other going.</p><Link className="ghost" href="/materials">Upload your material</Link></div>
        </div>
      </section>
      <footer>
        <img className="logo" src={logo} alt="" />
        <strong>Kanji</strong>
        <nav aria-label="Footer"><a href="#story">How it works</a><a href="#row">Free books</a><Link href={signed ? "/dashboard" : "/signin"}>{signed ? "Open app" : "Sign in"}</Link></nav>
        <small>Built on Sui, Walrus and DeepBook. Test money is fake.</small>
      </footer>
    </>
  );
}

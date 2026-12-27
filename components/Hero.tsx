"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { hero, logo } from "@/frontend/data";
import { useSigned } from "@/frontend/session";

const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

export default function Hero() {
  const signed = useSigned();
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const q = matchMedia("(max-width:700px)");
    const set = () => setPhone(q.matches);
    set();
    q.addEventListener("change", set);
    return () => q.removeEventListener("change", set);
  }, []);
  return (
    <main className="stage">
      <img className="logo" src={logo} alt="Kanji logo, a yeti reading" />
      <div className="pic"><img src={hero} alt="Lofi the Yeti reading by lantern light on a floating island" /></div>
      <nav aria-label="Main">
        <button data-go="story" onClick={() => jump("story")}>How it works</button>
        <button data-go="row" onClick={() => jump("row")}>Free books</button>
        <Link href={signed ? "/dashboard" : "/signin"} className="signin">{signed ? "Open app" : "Sign in"}</Link>
      </nav>
      <svg className="word" viewBox={phone ? "20 232 450 180" : "0 0 736 414"} preserveAspectRatio="xMinYMax meet" role="img" aria-label="Kanji">
        <text x="27" y="375" fill="#efeaf8" fontSize="178" fontWeight="500" letterSpacing="-8">
          Kanji<tspan fontSize="34" dx="14" dy="-90" letterSpacing="0">✻</tspan>
        </text>
      </svg>
      <div className="side">
        <h1>Bet on yourself. Rebuild your reading habit with the Yeti.</h1>
        <p>Pledge, read, chat with Lofi, get your money back.</p>
      </div>
      <Link className="go" href={signed ? "/dashboard" : "/signin"}>Get started <i aria-hidden="true">→</i></Link>
    </main>
  );
}

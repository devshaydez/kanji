"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { logo, mountain } from "@/frontend/data";
import { returnTo, useSigned } from "@/frontend/session";

const tabs = [["My climb", "/dashboard"], ["Library", "/library"], ["Materials", "/materials"], ["Journal", "/journal"], ["Expeditions", "/expeditions"], ["History", "/history"], ["Settings", "/settings"]] as const;
export default function AppShell({ children, open = false, showLogo = false }: { children: ReactNode; open?: boolean; showLogo?: boolean }) {
  const path = usePathname();
  const signed = useSigned();
  const nav = useRef<HTMLElement>(null);
  const dot = useRef<HTMLElement>(null);
  const [more, setMore] = useState(false);
  const current = path.startsWith("/books") || path.startsWith("/uploads") ? "/library" : path.startsWith("/leaderboard") ? "/dashboard" : path;
  useEffect(() => {
    const place = () => {
      let el = nav.current?.querySelector<HTMLElement>("[aria-current]");
      if (!el?.offsetWidth) el = nav.current?.querySelector<HTMLElement>("[data-more]");
      if (el && dot.current) dot.current.style.left = `${el.offsetLeft + el.offsetWidth / 2}px`;
    };
    place();
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [current]);
  return (
    <div id="lb" style={{ backgroundImage: `linear-gradient(180deg,#0a0724cc,#08061af2 60%),url(${mountain})` }}>
      {showLogo && (open || signed !== false) && <Link className="home" href="/" aria-label="Kanji, back to the landing page"><img className="logo" src={logo} alt="" /></Link>}
      <nav className="tab" aria-label="App" ref={nav}>
        {tabs.map(([name, href], i) => <Link key={href} href={href} className={i > 2 ? "extra" : ""} aria-current={href === current ? "page" : undefined}>{name}</Link>)}
        <button data-more data-on={tabs.slice(3).some(([, href]) => href === current) || undefined} onClick={() => setMore(!more)}>More</button>
        <i className="dot" ref={dot} />
      </nav>
      {more && <div className="moresheet" onClick={() => setMore(false)}>{tabs.slice(3).map(([name, href]) => <Link key={href} href={href}>{name}</Link>)}</div>}
      <div id="lbb">
        {!open && signed === false ? (
          <div className="gate">
            <img src={logo} alt="" />
            <h3>Sign in to continue</h3>
            <p>Your library, goals and groups are saved to your account.</p>
            <Link className="go" href="/signin" onClick={() => returnTo(path)}>Sign in <i>→</i></Link>
            <Link href="/">Back to the landing page</Link>
          </div>
        ) : !open && signed === null ? <p>Loading…</p> : (
          <>
            {children}
          </>
        )}
      </div>
    </div>
  );
}

"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { logo } from "@/frontend/data";
export default function JudgePreview() {
  const router = useRouter(); const started = useRef(false); const [error, setError] = useState("");
  useEffect(() => {
    if (started.current) return; started.current = true;
    fetch("/api/judge", { method: "POST" }).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Judge preview could not start.");
      router.replace(d.readPath);
    }).catch((e) => setError(e instanceof Error ? e.message : "Judge preview could not start."));
  }, [router]);
  return <main className="signpage"><div className="gate">
    <img className="lofi-face" src={logo} alt="Lofi" />
    <p className="demo"><b>Judge preview</b></p>
    <h3>One page. One camp. Under two minutes.</h3>
    <p>Fresh demo account, prepared reading from The Yellow Wallpaper, $5 of test money locked. Test money is fake. Read page 1, chat with Lofi, get $2.50 back and watch the Yeti climb to Camp 1. Normal accounts keep the normal rules.</p>
    {error ? <><p role="alert">{error}</p><button className="go" onClick={() => location.reload()}>Try again</button></> : <p role="status">Preparing your climb…</p>}
  </div></main>;
}

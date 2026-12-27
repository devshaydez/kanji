"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import Guide from "@/components/Guide";
import { api, errText, type HistoryResponse } from "@/frontend/api";
import { coverFor } from "@/frontend/data";
import { dollars, fmtWhen } from "@/frontend/format";

export default function History() {
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [badges, setBadges] = useState<{ earned: string[]; catalog: { id: string; how: string; earned: boolean }[]; streak: number } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.history().then(setData).catch((e) => setError(errText(e, "History could not be loaded.")));
    api.badges().then(setBadges).catch(() => {});
  }, []);
  const titleFor = (goalId: string) => data?.goals.find((g) => g.id === goalId)?.bookTitle ?? "A book";
  return (
    <AppShell>
      <h3>History</h3><Guide>Every step you’ve taken is here.</Guide>
      {error ? <p role="alert">{error}</p> : data === null ? <p>Loading your history…</p> : (<>
        {!data.checkins.length && !data.goals.length && <><p>No history yet. Your check-ins and badges will collect here.</p><div className="acts"><Link className="go" href="/library">Start reading <i>→</i></Link></div></>}
        {data.goals.map((g) => (
          <div className="pick" key={g.id}>
            <img src={coverFor(g.bookId)} alt="" />
            <span><b>{g.bookTitle}</b><br />{g.status} · {dollars(g.returnedMicro)} returned · {dollars(g.charityMicro)} to the Lofi Foundation</span>
            <i>{g.milestones.filter((m) => m.status === "passed").length} of {g.milestones.length} camps</i>
          </div>
        ))}
        {data.checkins.length > 0 && <h4>Check-ins</h4>}
        {[...data.checkins].reverse().map((c) => (
          <div className="row" key={c.id}>
            <span><b>{titleFor(c.goalId)}</b> · camp {c.milestoneIndex + 1} · {c.mode === "practice" ? "practice" : "with Lofi"}<br /><small>{fmtWhen(c.createdAt)}</small></span>
            <b>{c.status}{c.scorePercent !== null && Number.isFinite(c.scorePercent) ? ` · ${Math.round(c.scorePercent)}%` : ""}</b>
          </div>
        ))}
        {badges && (<>
          <h4>Badges</h4>
          <p>{badges.streak} day streak.</p>
          {badges.catalog.map((b) => <p className="badge" key={b.id}>{b.earned ? "⛺" : "○"} {b.id.replaceAll("-", " ")}: {b.how}</p>)}
        </>)}
      </>)}
    </AppShell>
  );
}

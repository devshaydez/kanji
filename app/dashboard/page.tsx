"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import Guide from "@/components/Guide";
import Climb from "@/components/Climb";
import { api, errText, type DashboardGoal, type DashboardResponse } from "@/frontend/api";
import { coverFor } from "@/frontend/data";
import { sponsorSignExecute } from "@/frontend/enoki";
import { addToCalendar, dollars, fmtWhen } from "@/frontend/format";
import { loadMe } from "@/frontend/session";

export default function Dashboard() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [view, setView] = useState<"main" | "climb" | "goal" | "cancel">("main");
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    api.dashboard().then((r) => { setData(r); setError(""); })
      .catch((e) => setError(errText(e, "Your climb could not be loaded.")));
  }, []);
  useEffect(load, [load]);
  if (error) return <AppShell><p role="alert">{error}</p><div className="acts"><button className="go" onClick={load}>Try again <i>→</i></button></div></AppShell>;
  if (!data) return <AppShell><p>Loading your climb…</p></AppShell>;

  const goal: DashboardGoal | undefined =
    data.goals.find((g) => g.id === selected) ??
    data.goals.find((g) => g.status === "active") ??
    data.goals[0];
  if (!goal)
    return <AppShell><h3>Hi {data.user.name}</h3><Guide>{data.companion.line}</Guide><p>You don’t have a goal yet. Pick a book and I’ll meet you at the trailhead.</p><div className="acts"><Link className="go" href="/library">Browse books <i>→</i></Link><Link href="/leaderboard">Leaderboard</Link></div></AppShell>;

  const next = goal.milestones.find((m) => m.status === "open" || m.status === "pending-payout");
  const readHref = goal.materialId ? "/materials" : `/books/${goal.bookId}/read?goal=${goal.id}`;
  const checkHref = goal.materialId ? "/materials" : `/books/${goal.bookId}/check-in?goal=${goal.id}&milestone=${next?.index ?? 0}`;

  /** Run a goal action; when the API returns a transaction to sign,
   *  sponsor, sign, execute, then reconcile before calling it done. */
  const act = async (kind: "cancel" | "settle" | "badge") => {
    setBusy(true);
    setStatus("");
    try {
      const r = kind === "cancel" ? await api.cancelGoal(goal.id)
        : kind === "settle" ? await api.settleGoal(goal.id)
        : await api.mintBadge(goal.id);
      let note = r.note;
      if (r.txKindBytes) {
        setStatus("A Google popup may appear so you can approve this.");
        const signedTx = await sponsorSignExecute(r.txKindBytes);
        if (kind === "badge") {
          note = r.note;
        } else {
          const rec = await api.reconcileGoal(goal.id, signedTx.digest);
          note = rec.note;
        }
      }
      setStatus(note);
      setView("main");
      load();
      void loadMe(true);
    } catch (e) {
      setStatus(errText(e));
    } finally { setBusy(false); }
  };

  const share = async () => {
    try {
      const { card } = await api.shareCard(goal.id);
      const text = `${card.headline}. ${card.milestonesPassed} of ${card.milestonesTotal} camps passed, ${card.pagesCounted} pages counted. ${card.tagline}`;
      await navigator.clipboard?.writeText(text);
      setStatus("Share card copied. Paste it anywhere.");
    } catch (e) { setStatus(errText(e)); }
  };

  const campLabel = (i: number) => (i === goal.milestones.length - 1 ? "Summit" : `Camp ${i + 1}`);
  return (
    <AppShell>
      {view === "main" && (<>
        <h3>Hi {data.user.name}, your climb</h3><Guide>{goal.mountain.lofiLine}</Guide>
        <button type="button" className="pick" onClick={() => setView("climb")} aria-label={`See Yeti climb for ${goal.bookTitle}`}><img src={coverFor(goal.bookId)} alt="" /><span><b>{goal.bookTitle}</b>{goal.demo ? "Demo goal. Test money is fake." : "Test money is fake."}</span><i>See climb →</i></button>
        {data.goals.length > 1 && (
          <div className="chips">{data.goals.map((g) => (
            <button key={g.id} aria-pressed={g.id === goal.id} onClick={() => setSelected(g.id)}>{g.bookTitle} · {g.status}</button>
          ))}</div>
        )}
        <div className="stats">
          <div><b>{goal.progress.pagesCounted}</b>pages counted</div>
          <div><b>{data.user.streak}</b>day streak</div>
          <div><b>{Math.round(goal.mountain.trailPercent)}%</b>of trail walked</div>
          <div><b>{dollars(data.totals.lockedMicro)}</b>locked</div>
          <div><b>{dollars(data.totals.returnedMicro)}</b>returned</div>
          <div><b>{dollars(data.totals.pendingPayoutMicro)}</b>payout pending</div>
        </div>
        <p>{goal.mountain.label} {goal.mountain.campName}.</p>
        {next && <p>Next: <b>{campLabel(next.index)}</b>, page {next.endPage}, due {fmtWhen(next.deadline)}. {dollars(next.shareMicro)} of test money at stake.</p>}
        {goal.grace?.inGrace && <p className="warn">Grace period: settle opens {fmtWhen(goal.grace.settleOpensAt)}. A pass can still land, and you can dispute a result until then.</p>}
        {goal.disputes.map((d) => <p key={d.id}>Dispute on camp {d.milestoneIndex + 1}: {d.status}. {d.copy}</p>)}
        {goal.vouches.length > 0 && <p>{goal.vouches.length} vouch{goal.vouches.length === 1 ? "" : "es"} from your expedition. {goal.vouchNote}</p>}
        <p role="status">{status}</p>
        <div className="acts">
          <Link className="go" href={readHref}>Continue reading <i>→</i></Link>
          {next?.status === "open" && <Link href={checkHref}>Check-in</Link>}
          <button onClick={() => setView("goal")}>Open goal</button>
          <Link href="/library">New goal</Link>
          <Link href="/leaderboard">Leaderboard</Link>
        </div>
      </>)}
      {view === "climb" && (<>
        <button onClick={() => setView("main")}>← My climb</button><h3>{goal.bookTitle}</h3>
        <Guide>{goal.mountain.label}</Guide>
        <Climb key={goal.id} autoReplay pages={goal.totalPages} end={goal.goalEnd.slice(0, 10)} milestones={goal.milestones} trailPercent={goal.mountain.trailPercent} pagesCounted={goal.mountain.pagesCounted} totalPages={goal.mountain.totalPages} />
        <div className="acts"><Link className="go" href={readHref}>Continue reading <i>→</i></Link><button onClick={() => setView("goal")}>Open goal</button></div>
      </>)}
      {view === "goal" && (<>
        <button onClick={() => setView("main")}>← My climb</button><h3>Your goal</h3><p>{goal.bookTitle}</p>
        <ul className="results">{goal.milestones.map((m) => (
          <li key={m.index} className={m.status === "passed" ? "ok" : ""}>
            <span>{campLabel(m.index)} · pages {m.startPage} to {m.endPage} · {fmtWhen(m.deadline)} · {dollars(m.shareMicro)}</span>
            <b>{m.status === "pending-payout" ? "Passed, payout pending" : m.status}</b>
          </li>
        ))}</ul>
        <p>{goal.onChain.note}</p>
        {goal.onChain.explorer && <p><a href={goal.onChain.explorer} target="_blank" rel="noreferrer">See the pledge transaction</a></p>}
        {goal.skimmedPages.length > 0 && <p>Pages to revisit: {goal.skimmedPages.join(", ")}</p>}
        {goal.grace && <p>Final deadline {fmtWhen(goal.grace.finalDeadline)}. Grace ends {fmtWhen(goal.grace.graceEndsAt)}.</p>}
        <p role="status">{status}</p>
        <div className="acts">
          <button onClick={() => addToCalendar(goal.bookTitle, goal.milestones.map((m) => [campLabel(m.index), new Date(m.deadline)]))}>Add to calendar</button>
          <button onClick={() => void share()}>Share card</button>
          {goal.status === "active" && Date.now() - Date.parse(goal.createdAt) < 86400000 && goal.milestones.every((m) => m.status === "open") && (
            <button disabled={busy} onClick={() => setView("cancel")}>Cancel goal</button>
          )}
          {goal.status === "active" && goal.grace?.settleTimeReached && (
            <button disabled={busy} onClick={() => void act("settle")}>Settle goal</button>
          )}
          {goal.mountain.summitReached && !goal.onChain.badgeId && (
            <button disabled={busy} onClick={() => void act("badge")}>Claim summit badge</button>
          )}
          {goal.onChain.badgeId && <span>Summit badge claimed.</span>}
        </div>
      </>)}
      {view === "cancel" && (<>
        <h3>Cancel this goal?</h3>
        <p>{dollars(goal.pledgeMicro - goal.returnedMicro)} of test money will be returned. Test money is fake.</p>
        <p role="status">{status}</p>
        <div className="acts">
          <button className="go" disabled={busy} onClick={() => void act("cancel")}>Confirm <i>→</i></button>
          <button onClick={() => setView("goal")}>Keep goal</button>
        </div>
      </>)}
    </AppShell>
  );
}

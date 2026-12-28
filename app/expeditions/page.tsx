"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import Guide from "@/components/Guide";
import BookPicker from "@/components/BookPicker";
import DatePicker from "@/components/DatePicker";
import GoalFlow from "@/components/GoalFlow";
import Mountain from "@/components/Mountain";
import { api, errText, type Club, type GroupProgressRow } from "@/frontend/api";
import { fmtWhen, iso } from "@/frontend/format";
import { useMe } from "@/frontend/session";
import { suggestedCheckpointCount } from "@/frontend/checkpoints";

export default function Expeditions() {
  const me = useMe();
  const [list, setList] = useState<Club[] | null>(null);
  const [vouchNote, setVouchNote] = useState("");
  const [open, setOpen] = useState<Club | null>(null);
  const [progress, setProgress] = useState<GroupProgressRow[] | null>(null);
  const [name, setName] = useState("");
  const [bookId, setBookId] = useState("");
  const [bookPages, setBookPages] = useState<Record<string, number>>({});
  const [days, setDays] = useState(["Mon", "Wed", "Fri"]);
  const [end, setEnd] = useState(iso(new Date(Date.now() + 28 * 86400000)));
  const [amount, setAmount] = useState<number>(10);
  const [perSession, setPerSession] = useState(15);
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [locking, setLocking] = useState(false);
  const [reportReason, setReportReason] = useState("");

  const load = useCallback(() => {
    api.expeditions().then((r) => { setList(r.expeditions); setVouchNote(r.vouchNote); })
      .catch((e) => setStatus(errText(e, "Expeditions could not be loaded.")));
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    api.books().then((r) => setBookPages(Object.fromEntries(r.books.map((b) => [b.id, b.approxPages])))).catch(() => {});
  }, []);
  useEffect(() => {
    const s = me?.user.settings;
    if (!s) return;
    if (s.readingDays?.length) setDays(s.readingDays);
    if (s.sessionMinutes) setPerSession(Math.min(50, Math.max(5, Math.round(s.sessionMinutes / 2))));
    // Saved reading choices seed the setup once per account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.user.id]);

  const openDetail = async (club: Club) => {
    setStatus("");
    setLocking(false);
    try {
      const r = await api.expedition(club.id);
      setOpen(r.expedition);
      setProgress(r.progress);
      setVouchNote(r.vouchNote);
    } catch (e) { setStatus(errText(e)); }
  };
  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    try { setStatus(await fn()); load(); if (open) await openDetail(open); }
    catch (e) { setStatus(errText(e)); }
    finally { setBusy(false); }
  };

  if (locking && open) {
    return <GoalFlow expeditionId={open.id} materialTitle={open.bookTitle ?? open.name}
      materialPages={open.material?.totalPages ?? open.bookPages ?? undefined}
      presetAmount={open.pledgeDollars ?? 10}
      onRead={() => { setLocking(false); void openDetail(open); }} />;
  }

  return (
    <AppShell>
      {!open ? (<>
        <h3>Expeditions</h3><Guide>Mountains feel smaller with company.</Guide>
        <p>Climb with friends and see each other’s progress on one mountain. Each member locks their own pledge. One person missing does not affect anyone else’s money. Test money is fake.</p>
        <h4>Start one</h4>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Expedition name" aria-label="Expedition name" />
        <BookPicker value={bookId} onChange={setBookId} />
        <h4>Reading days</h4>
        <div className="chips">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <button key={d} aria-pressed={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>{d}</button>
        ))}</div>
        <h4>End date</h4>
        <DatePicker value={end} min={iso(new Date(Date.now() + 86400000))} onChange={setEnd} />
        <h4>Pages per session: <b>{perSession}</b></h4>
        <input type="range" min={5} max={50} step={5} value={perSession} onChange={(e) => setPerSession(+e.target.value)} aria-label="Pages per session" />
        <h4>Pledge each (test dollars)</h4>
        <div className="chips">{([5, 10, 20, 50] as const).map((v) => <button key={v} aria-pressed={amount === v} onClick={() => setAmount(v)}>${v}</button>)}</div>
        <label>Or your own amount in test dollars <input type="number" min={1} step={1} value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} aria-label="Pledge amount in test dollars" /></label>
        <p>{suggestedCheckpointCount({ pages: bookPages[bookId] || 40, perSession, readingDaysPerWeek: days.length, durationDays: Math.max(1, Math.round((+new Date(`${end}T12:00`) - Date.now()) / 86400000)), pledgeDollars: amount })} checkpoints on this mountain. They adjust with pace, days, end date and pledge.</p>
        <div className="acts"><button className="go" disabled={busy || !name.trim() || !days.length} onClick={() => void run(async () => {
          const r = await api.createExpedition({ bookId, name: name.trim(), pledgeDollars: amount, pagesPerSession: perSession, days, endDate: new Date(`${end}T12:00`).toISOString(), milestoneCount: suggestedCheckpointCount({ pages: bookPages[bookId] || 40, perSession, readingDaysPerWeek: days.length, durationDays: Math.max(1, Math.round((+new Date(`${end}T12:00`) - Date.now()) / 86400000)), pledgeDollars: amount }) });
          await openDetail(r.expedition);
          return `Created. Invite code: ${r.expedition.inviteCode ?? "shown in the group"}.`;
        })}>Create <i>→</i></button></div>
        <h4>Expeditions</h4>
        {list === null ? <p>Loading expeditions…</p> : list.length === 0 ? <p>No expeditions yet. Start the first one above.</p> :
          list.map((c) => (
            <div className="row" key={c.id}>
              <span><b>{c.name}</b><br />{c.bookTitle ?? "A book"} · {c.memberCount} of {c.cap ?? 8} climbers{c.pledgeDollars ? ` · $${c.pledgeDollars} test dollars each` : ""}</span>
              <button onClick={() => void openDetail(c)}>Open</button>
            </div>
          ))}
        <p role="status">{status}</p>
      </>) : (<>
        <button onClick={() => { setOpen(null); setProgress(null); load(); }}>← Expeditions</button>
        <h3>{open.name}</h3>
        <p>{open.bookTitle ?? "A book"}. {open.note}</p>
        {open.schedule && <p>{open.schedule.pagesPerSession} pages a session, {open.schedule.days.join(", ")}, {open.schedule.milestoneCount} checkpoints, ends {fmtWhen(open.schedule.endDate)}.</p>}
        {open.pledgeNote && <p>{open.pledgeNote} Test money is fake.</p>}
        {progress ? (<>
          <Mountain checkpointCount={open.schedule?.milestoneCount} members={progress.map((p) => ({
            name: p.userId === me?.user.id ? "You" : p.name,
            heightPercent: p.mountain?.heightPercent ?? 0,
            trailPercent: p.mountain?.trailPercent ?? 0,
            pagesCounted: p.pagesCounted,
            totalPages: p.totalPages,
            you: p.userId === me?.user.id,
          }))} />
          <h4>Members</h4>
          {progress.map((p) => (
            <div className="row" key={p.userId}>
              <span><b>{p.userId === me?.user.id ? "You" : p.name}</b> · {p.mountain?.label ?? "At the start"} · {p.pagesCounted} of {p.totalPages} pages counted · {p.milestonesPassed} of {p.milestonesTotal} camps · {Math.round(p.mountain?.trailPercent ?? 0)}% of trail · {p.vouchesReceived} vouches</span>
              <span className="acts2">
                {p.userId !== me?.user.id && p.goalId && (
                  <button disabled={busy} onClick={() => void run(async () => {
                    const r = await api.vouch(open.id, p.goalId!, Math.min(p.milestonesPassed, Math.max(0, p.milestonesTotal - 1)));
                    return `${r.note} ${r.vouchCount} vouches so far.`;
                  })}>Vouch</button>
                )}
                {open.isCreator && p.userId !== me?.user.id && (
                  <button disabled={busy} onClick={() => void run(async () => {
                    const r = await api.removeExpeditionMember(open.id, p.userId);
                    setProgress(r.progress);
                    return r.note;
                  })}>Remove</button>
                )}
              </span>
            </div>
          ))}
          <p>{vouchNote}</p>
          {open.inviteCode && <p>Invite code: <b>{open.inviteCode}</b></p>}
          <div className="acts">
            <button className="go" onClick={() => setLocking(true)}>Lock my pledge <i>→</i></button>
            {open.materialId
              ? <Link href="/materials">Read the material</Link>
              : <Link href={`/books/${open.bookId}/read`}>Read the book</Link>}
            <button disabled={busy} onClick={() => void run(async () => {
              const r = await api.inviteToExpedition(open.id);
              return `${r.note} New invite code: ${r.invite.code}`;
            })}>New invite code</button>
            {open.inviteCode && <button onClick={() => { void navigator.clipboard?.writeText(`Join my Kanji expedition with code ${open.inviteCode}`); setStatus("Invite copied."); }}>Copy invite</button>}
            <button disabled={busy} onClick={() => void run(async () => {
              const r = await api.leaveExpedition(open.id);
              setOpen(null); setProgress(null);
              return `${r.note} Leaving closes material access. Your pledge is untouched.`;
            })}>Leave expedition</button>
          </div>
        </>) : (<>
          <p>Join with an invite code to see member progress. Seeded expeditions are open.</p>
          <input value={code} onChange={(e) => setCode(e.target.value.trim())} placeholder="Invite code" aria-label="Invite code" />
          <div className="acts">
            <button className="go" disabled={busy} onClick={() => void run(async () => {
              const r = await api.joinExpedition(open.id, code || undefined);
              await openDetail(r.expedition);
              return r.note;
            })}>Join <i>→</i></button>
            {code && <button disabled={busy} onClick={() => void run(async () => (await api.declineInvite(open.id, code)).note)}>Decline invite</button>}
          </div>
        </>)}
        <h4>Report this group</h4>
        <input value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder="What is wrong?" aria-label="Report reason" />
        <div className="acts"><button disabled={busy || !reportReason.trim()} onClick={() => void run(async () => (await api.reportExpedition(open.id, reportReason.trim())).note)}>Send report</button></div>
        <p role="status">{status}</p>
      </>)}
    </AppShell>
  );
}

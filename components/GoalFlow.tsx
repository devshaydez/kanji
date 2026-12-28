"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import Climb from "@/components/Climb";
import DatePicker from "@/components/DatePicker";
import MoneyMoves from "@/components/MoneyMoves";
import { api, errText, type CreateGoalResponse, type PledgeDisclosure } from "@/frontend/api";
import type { Book } from "@/frontend/data";
import { sponsorSignExecute } from "@/frontend/enoki";
import { dollars, fmt, fmtWhen, iso, positive } from "@/frontend/format";
import { loadMe, returnTo, useMe, useSigned } from "@/frontend/session";
import { clampCheckpointCount, suggestedCheckpointCount } from "@/frontend/checkpoints";

type Step = "setup" | "amount" | "review" | "locking" | "locked" | "failed";
const week = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function finishDate(pages: number, perSession: number, days: string[]) {
  const d = new Date();
  let left = Math.ceil(pages / Math.max(1, perSession));
  while (left > 0) { d.setDate(d.getDate() + 1); if (days.includes(week[d.getDay()])) left--; }
  return iso(d);
}

export interface GoalFlowProps {
  book?: Book;
  materialId?: string;
  materialTitle?: string;
  materialPages?: number;
  expeditionId?: string;
  presetAmount?: number;
  onRead?: (goalId: string) => void;
}

export default function GoalFlow({ book, materialId, materialTitle, materialPages, expeditionId, presetAmount, onRead }: GoalFlowProps) {
  const signed = useSigned();
  const me = useMe();
  const router = useRouter();
  const [step, setStep] = useState<Step>("setup");
  const [perSession, setPerSession] = useState(15);
  const [days, setDays] = useState(["Mon", "Wed", "Fri"]);
  const [chosen, setChosen] = useState("");
  const [amount, setAmount] = useState<number>(presetAmount ?? 10);
  // Checkpoint count follows the committed amount (chip tap or blur),
  // not every keystroke, so typing cannot flip camps and shift layout
  // while the reader is scrolling the amount screen.
  const [committedAmount, setCommittedAmount] = useState<number>(presetAmount ?? 10);
  const amountRef = useRef<HTMLInputElement>(null);
  const lockInFlight = useRef(false);
  const [demoMinutes, setDemoMinutes] = useState(30);
  const [checkpointChoice, setCheckpointChoice] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CreateGoalResponse | null>(null);
  const [disclosure, setDisclosure] = useState<PledgeDisclosure | null>(null);
  const title = book?.title ?? materialTitle ?? "Your material";
  const pages = Math.round(positive(book?.pages ?? materialPages)) || 40;
  const demo = Boolean(me?.user.demo);
  const suggested = finishDate(pages, perSession, days.length ? days : ["Mon"]);
  const end = chosen || suggested;
  // Checkpoints follow the goal: pace, reading days, end date and
  // pledge move the suggested count, the stepper overrides it.
  const suggestedCheckpoints = suggestedCheckpointCount({
    pages,
    perSession,
    readingDaysPerWeek: days.length,
    durationDays: demo ? undefined : Math.max(1, Math.round((+new Date(`${end}T12:00`) - Date.now()) / 86400000)),
    pledgeDollars: committedAmount,
  });
  const milestoneCount = clampCheckpointCount(checkpointChoice ?? suggestedCheckpoints, pages);
  const sessionsNeeded = Math.ceil(pages / Math.max(1, perSession));
  const previewDurationMs = demo
    ? demoMinutes * 60000
    : Math.max(1, Math.round((+new Date(`${end}T12:00`) - Date.now()) / 86400000)) * 86400000;
  // Stable preview camps: deadlines must not move on every render,
  // or camp labels and status text keep shifting the page under scroll.
  const previewMilestones = useMemo(() => {
    const previewStart = Date.now();
    return Array.from({ length: milestoneCount }, (_, i) => ({
      startPage: Math.floor((i * pages) / milestoneCount) + 1,
      endPage: Math.floor(((i + 1) * pages) / milestoneCount),
      deadline: new Date(previewStart + Math.round(((i + 1) * previewDurationMs) / milestoneCount)).toISOString(),
      status: "open",
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [milestoneCount, pages, demo, demoMinutes, end]);

  useEffect(() => { if (signed === false) { returnTo(location.pathname + location.search); router.replace("/signin"); } }, [signed, router]);
  useEffect(() => {
    const s = me?.user.settings;
    if (!s) return;
    if (s.readingDays?.length) setDays(s.readingDays);
    if (s.sessionMinutes) setPerSession(Math.min(50, Math.max(5, Math.round(s.sessionMinutes / 2))));
    // Saved reading choices seed the setup once per account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.user.id]);
  useEffect(() => { if (signed) api.goals().then((r) => setDisclosure(r.disclosure)).catch(() => {}); }, [signed]);
  // Each pledge step starts at the top, instantly. Smooth scrolling to
  // a step while the amount input still holds focus made the page
  // fight caret visibility and jump back and forth.
  useEffect(() => {
    amountRef.current?.blur();
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [step]);

  if (!signed) return <AppShell><p>Loading…</p></AppShell>;

  const advance = (next: number) => setProgress((prev) => Math.max(prev, next));
  const lock = async () => {
    if (lockInFlight.current) return;
    lockInFlight.current = true;
    setError("");
    setProgress(0);
    setStep("locking");
    try {
      const daysCount = Math.max(1, Math.round((+new Date(`${end}T12:00`) - Date.now()) / 86400000));
      const created = await api.createGoal({
        ...(expeditionId ? { expeditionId } : materialId ? { materialId } : { bookId: book!.slug }),
        pledgeDollars: amount,
        milestoneCount,
        ...(demo ? { demo: true, demoMinutes } : { days: daysCount }),
      });
      advance(1);
      if (created.txKindBytes) {
        // A Google popup may appear while signing.
        const signedTx = await sponsorSignExecute(created.txKindBytes);
        advance(2);
        if (!signedTx.pledgeId) throw new Error("The pledge landed but could not be read back. Nothing was attached yet. Open your climb and try again.");
        await api.updateGoal(created.goal.id, { pledgeId: signedTx.pledgeId, digest: signedTx.digest });
      }
      advance(2);
      const fresh = await api.goal(created.goal.id).catch(() => null);
      setResult({ ...created, goal: fresh?.goal ?? created.goal });
      await loadMe(true);
      setStep("locked");
    } catch (e) {
      setError(errText(e, "Your pledge did not go through. No money was taken."));
      setStep("failed");
    } finally {
      lockInFlight.current = false;
    }
  };

  const goal = result?.goal;
  return (
    <AppShell>
      <p className="demo">{demo ? "Demo money only. Test money is fake." : "Test money is fake. It has no real value."}</p>
      {step === "setup" && (<>
        <h3>Set your goal</h3><p>{title}</p>
        <h4>Pages per session: <b>{perSession}</b></h4>
        <input type="range" min={5} max={50} step={5} value={perSession} onChange={(e) => { setPerSession(+e.target.value); setChosen(""); }} aria-label="Pages per session" />
        <h4>Reading days</h4>
        <div className="chips">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <button key={d} aria-pressed={days.includes(d)} onClick={() => { setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d]); setChosen(""); }}>{d}</button>
          ))}
        </div>
        {demo ? (<>
          <h4>Demo length</h4>
          <div className="chips">{[10, 30, 60].map((m) => <button key={m} aria-pressed={demoMinutes === m} onClick={() => setDemoMinutes(m)}>{m} minutes</button>)}</div>
          <p>Demo goals run on a short clock so you can see a whole climb. One active demo goal at a time.</p>
        </>) : (<>
          <h4>End date</h4>
          <DatePicker value={end} min={iso(new Date(Date.now() + 86400000))} onChange={setChosen} />
          {end < suggested && <p className="warn">That date is tight. At this pace you would finish around {fmt(new Date(`${suggested}T12:00`))}.</p>}
        </>)}
        <h4>Checkpoints: <b>{milestoneCount}</b></h4>
        <div className="chips">
          <button aria-label="Fewer checkpoints" disabled={milestoneCount <= Math.min(2, pages)} onClick={() => setCheckpointChoice(clampCheckpointCount(milestoneCount - 1, pages))}>−</button>
          <button aria-label="More checkpoints" disabled={milestoneCount >= Math.min(10, pages)} onClick={() => setCheckpointChoice(clampCheckpointCount(milestoneCount + 1, pages))}>+</button>
          {checkpointChoice !== null && checkpointChoice !== suggestedCheckpoints && (
            <button onClick={() => setCheckpointChoice(null)}>Use {suggestedCheckpoints} for this goal</button>
          )}
        </div>
        <p>Checkpoints follow your goal. Change your pace, reading days or end date and the mountain adjusts. Each checkpoint is one chat with Lofi and one share back.</p>
        <h4>Your climb</h4>
        <Climb
          pages={pages}
          end={demo ? iso(new Date(Date.now() + demoMinutes * 60000)) : end}
          milestones={previewMilestones}
          trailPercent={0}
          pagesCounted={0}
          totalPages={pages}
          preview
          statusLine={`${sessionsNeeded} session${sessionsNeeded===1?"":"s"} at ${perSession} pages, ${days.length} reading day${days.length === 1 ? "" : "s"} a week, ${milestoneCount} checkpoints across ${pages} pages. At this pace you finish around ${fmt(new Date(`${suggested}T12:00`))}.`}
        />
        <div className="acts"><button className="go" disabled={!days.length} onClick={() => setStep("amount")}>Next <i>→</i></button></div>
      </>)}
      {step === "amount" && (<>
        <h3>How much will you lock?</h3>
        <p>Pledge any amount in test dollars. Test money is fake, it has no real value.</p>
        <div className="chips">{([5, 10, 20, 50] as const).map((v) => <button key={v} aria-pressed={amount === v} onClick={() => { setAmount(v); setCommittedAmount(v); }}>${v}</button>)}</div>
        <label>Or your own amount in test dollars <input ref={amountRef} type="number" inputMode="numeric" min={1} step={1} value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} onBlur={() => setCommittedAmount(amount)} aria-label="Pledge amount in test dollars" /></label>
        <p>No maximum. If the test pool cannot fill your amount, you are told plainly and no money is taken.</p>
        <p>${(amount / milestoneCount).toFixed(2)} comes back at each of the {milestoneCount} checkpoints you pass.</p>
        <Climb
          pages={pages}
          end={demo ? iso(new Date(Date.now() + demoMinutes * 60000)) : end}
          milestones={previewMilestones}
          trailPercent={0}
          pagesCounted={0}
          totalPages={pages}
          preview
          statusLine={`${milestoneCount} checkpoints for a $${amount} pledge across ${pages} pages.`}
        />
        {disclosure && <p>{disclosure.text}</p>}
        {disclosure && <p className="pledge-addr">Unpassed shares route to the Lofi Foundation address {disclosure.charityAddress}. Testnet money is fake, so no real value reaches the foundation in this demo.</p>}
        <div className="acts">
          <button className="go" disabled={!(amount > 0)} onClick={() => { setCommittedAmount(amount); setStep("review"); }}>Next <i>→</i></button>
          <button onClick={() => setStep("setup")}>Back</button>
        </div>
      </>)}
      {step === "review" && (<>
        <h3>Check your pledge</h3>
        <dl>
          <dt>Book</dt><dd>{title}</dd>
          <dt>Schedule</dt><dd>{perSession} pages, {days.join(", ")}</dd>
          <dt>{demo ? "Demo length" : "Goal end"}</dt><dd>{demo ? `${demoMinutes} minutes` : fmt(new Date(`${end}T12:00`))}</dd>
          <dt>Amount</dt><dd>${amount} in test dollars. Test money is fake.</dd>
        </dl>
        <h4>The rules</h4>
        <p>Your pledge splits into {milestoneCount} equal shares, with any rounding remainder in the last share. Chat with Lofi at each milestone. Pass and that share comes back.</p>
        <p>You can cancel in the first 24 hours for a full refund if nothing has passed yet.</p>
        <p>Shares not passed by the final deadline (goal end plus 3 days, then a 48-hour grace period to dispute a result) go to the Lofi Foundation. What you can lose is the unpassed shares, and nothing else.</p>
        <MoneyMoves charityIsPlaceholder={disclosure?.charityIsPlaceholder} />
        {disclosure && <p>{disclosure.text}</p>}
        {!demo && <p>A Google popup may appear so you can approve the pledge. Nothing moves until you approve it.</p>}
        <div className="acts">
          <button className="go" onClick={lock}>Agree and lock <i>→</i></button>
          <button onClick={() => setStep("amount")}>Back</button>
        </div>
      </>)}
      {step === "locking" && (<div id="lk">
        <h3>Locking your pledge</h3><p>Please wait.</p>
        <ol>{["Preparing", "Converting", "Locking"].map((s, i) => <li key={s} className={i < progress ? "ok" : i === progress ? "now" : ""}>{s}</li>)}</ol>
      </div>)}
      {step === "failed" && (<>
        <h3>Your pledge didn’t go through</h3><p role="alert">{error}</p>
        <div className="acts">
          <button className="go" onClick={lock}>Try again <i>→</i></button>
          <button onClick={() => setStep("amount")}>Change amount</button>
          <Link href="/dashboard">Open my climb</Link>
        </div>
      </>)}
      {step === "locked" && goal && (<>
        <h3>Locked. Start climbing.</h3>
        <p>{dollars(goal.pledgeMicro)} of test money is locked{goal.demo ? " in demo mode" : ""}. Test money is fake.</p>
        <p>First camp: page {goal.milestones[0]?.endPage}, due {goal.milestones[0] ? fmtWhen(goal.milestones[0].deadline) : ""}.</p>
        <Climb pages={goal.totalPages} end={iso(new Date(goal.goalEnd))} milestones={goal.milestones} trailPercent={goal.mountain?.trailPercent} pagesCounted={goal.mountain?.pagesCounted ?? goal.pagesRead.length} totalPages={goal.totalPages} />
        <details><summary>Details</summary>
          <p>{goal.onChain.note}</p>
          {goal.onChain.explorer && <p><a href={goal.onChain.explorer} target="_blank" rel="noreferrer">See the pledge transaction</a></p>}
          {result?.disclosure && <p className="pledge-addr">Unpassed shares route to the Lofi Foundation address {result.disclosure.charityAddress}.</p>}
        </details>
        <div className="acts">
          {onRead ? <button className="go" onClick={() => onRead(goal.id)}>Start reading <i>→</i></button>
            : book ? <Link className="go" href={`/books/${book.slug}/read?goal=${goal.id}`}>Start reading <i>→</i></Link>
            : <Link className="go" href="/dashboard">Open my climb <i>→</i></Link>}
        </div>
        <p>{goal.mountain?.lofiLine ?? "I will meet you at base camp."}</p>
      </>)}
    </AppShell>
  );
}

"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  api, errData, errStatus, errText,
  type AnswerResponse, type Goal, type StartCheckinResponse,
} from "@/frontend/api";
import { logo, type Book } from "@/frontend/data";
import Climb from "./Climb";
import { sponsorSignExecute } from "@/frontend/enoki";
import { dollars, fmtWhen } from "@/frontend/format";
import { loadMe, useMe } from "@/frontend/session";

type Step = "intro" | "ask" | "grading" | "passed" | "failed" | "pending" | "lost" | "dispute" | "review" | "summit" | "missed" | "blocked";
type Final = Extract<AnswerResponse, { checkinId: string }>;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * Check-in with Lofi, graded on the server. Questions, hints, voice,
 * appeal, dispute and pending-payout retry all call the API; nothing is
 * scored or paid in the browser.
 */
export default function CheckIn({ book, goalId, milestoneIndex, onBack }: {
  book: Book; goalId?: string; milestoneIndex?: number; onBack?: () => void;
}) {
  const me = useMe();
  const [step, setStep] = useState<Step>("intro");
  const [goal, setGoal] = useState<Goal | null>(null);
  const [checkin, setCheckin] = useState<StartCheckinResponse | null>(null);
  const [question, setQuestion] = useState("");
  const [n, setN] = useState(0);
  const [total, setTotal] = useState(3);
  const [answer, setAnswer] = useState("");
  const [status, setStatus] = useState("");
  const [voice, setVoice] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [left, setLeft] = useState(90);
  const [final, setFinal] = useState<Final | null>(null);
  const [prePassTrail, setPrePassTrail] = useState<number | undefined>(undefined);
  const [reason, setReason] = useState("My answer was right");
  const [disputeText, setDisputeText] = useState("");
  const [busy, setBusy] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const perQuestion = me?.user.settings.longerCheckinTime ? 240 : 90;
  const milestone = goal?.milestones[milestoneIndex ?? goal.milestones.findIndex((m) => m.status === "open" || m.status === "pending-payout")];

  useEffect(() => {
    if (!goalId) return;
    api.goal(goalId).then((r) => setGoal(r.goal)).catch((e) => setStatus(errText(e)));
  }, [goalId]);
  useEffect(() => {
    if (step !== "ask") return;
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [step, n]);
  useEffect(() => () => { recorder.current?.stream.getTracks().forEach((t) => t.stop()); }, []);

  const showFinal = useCallback((r: Final) => {
    setPrePassTrail((prev) => prev ?? goal?.mountain?.trailPercent);
    setFinal(r);
    setGoal(r.goal);
    void loadMe(true);
    if (r.payoutState === "pending-payout") setStep("pending");
    else if (r.passed && r.mountain.summitReached) setStep("summit");
    else if (r.passed) setStep("passed");
    else setStep("failed");
  }, [goal?.mountain?.trailPercent]);

  const begin = async (useVoice: boolean) => {
    if (!goalId) return;
    setBusy(true);
    setStatus("");
    try {
      const started = await api.startCheckin(goalId, milestoneIndex ?? milestone?.index ?? 0);
      setCheckin(started);
      setQuestion(started.checkin.questions[0] ?? "");
      setTotal(started.checkin.totalQuestions);
      setN(0);
      setAnswer("");
      setTranscript("");
      setLeft(perQuestion);
      setVoice(useVoice);
      setStep("ask");
      if (useVoice) setStatus("Tap record when you are ready. Typing stays available.");
    } catch (e) {
      const data = errData(e);
      if (errStatus(e) === 409 && data.code === "pending-payout") {
        setStatus(errText(e));
        setFinal(null);
        setStep("pending");
        (window as unknown as { __kanjiRetryId?: string }).__kanjiRetryId = String(data.checkinId ?? "");
      } else if (errStatus(e) === 403) {
        const missing = Array.isArray(data.missingPages) ? data.missingPages.join(", ") : "";
        setStatus(`${errText(e)}${missing ? ` Pages still to count: ${missing}.` : ""}`);
        setStep("blocked");
      } else if (errStatus(e) === 502 || errStatus(e) === 503) {
        setStatus(errText(e));
        setStep("lost");
      } else {
        setStatus(errText(e));
        setStep("blocked");
      }
    } finally { setBusy(false); }
  };

  const handleAnswer = (r: AnswerResponse) => {
    if ("hint" in r) { setStatus(`Hint: ${r.hint}`); return; }
    if ("nextQuestion" in r) {
      setQuestion(r.nextQuestion);
      setN(r.answered);
      setTotal(r.totalQuestions);
      setAnswer("");
      setLeft(perQuestion);
      setStatus(r.borderline ? (r.note ?? "Close call. Lofi has one more question for you.") : "");
      setStep("ask");
      return;
    }
    showFinal(r);
  };

  const send = async () => {
    if (!checkin) return;
    if (answer.trim().length < 10) return setStatus("Say a little more. Answers under 10 characters cannot be scored.");
    setBusy(true);
    setStep("grading");
    try {
      handleAnswer(await api.answerCheckin(checkin.checkin.id, answer.trim()));
    } catch (e) {
      setStatus(errText(e, "The connection dropped. Nothing was scored."));
      setStep(errStatus(e) >= 500 ? "lost" : "ask");
    } finally { setBusy(false); }
  };

  const hint = async () => {
    if (!checkin) return;
    try { handleAnswer(await api.checkinHint(checkin.checkin.id)); }
    catch (e) { setStatus(errText(e)); }
  };

  const record = async () => {
    if (!checkin) return;
    if (recording) { recorder.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks.current, { type: rec.mimeType || "audio/webm" });
        setBusy(true);
        setStep("grading");
        try {
          const r = await api.voiceAnswer(checkin.checkin.id, blob);
          setTranscript(r.transcript);
          if ("nextQuestion" in r) {
            setQuestion(r.nextQuestion);
            setN(r.answered);
            setTotal(r.totalQuestions);
            setLeft(perQuestion);
            setStatus(r.followUp ? "Lofi is following up on what you said." : "");
            setStep("ask");
          } else showFinal(r);
        } catch (e) {
          setStatus(`${errText(e)} Type your answer instead. Nothing was scored as a fail.`);
          setVoice(false);
          setStep("ask");
        } finally { setBusy(false); }
      };
      recorder.current = rec;
      rec.start();
      setRecording(true);
      setStatus("Listening… tap stop when you finish. About two minutes at most.");
    } catch {
      setStatus("The microphone is blocked. Type your answer instead.");
      setVoice(false);
    }
  };

  const retryPayout = async () => {
    const id = final?.checkinId || (window as unknown as { __kanjiRetryId?: string }).__kanjiRetryId;
    if (!id) return setStatus("Open your climb to retry the payout from there.");
    setBusy(true);
    try {
      const r = await api.retryPayout(id);
      setStatus(r.note);
      if (r.payoutState === "passed") {
        setPrePassTrail((prev) => prev ?? goal?.mountain?.trailPercent);
        setGoal(r.goal);
        setFinal((prev) => prev ? { ...prev, goal: r.goal, mountain: r.mountain, payoutState: "passed", milestoneStatus: r.milestoneStatus, onChain: r.onChain } : prev);
        setStep(r.mountain.summitReached ? "summit" : "passed");
        void loadMe(true);
      }
    } catch (e) { setStatus(errText(e)); }
    finally { setBusy(false); }
  };

  const appeal = async () => {
    if (!final) return;
    setBusy(true);
    try {
      const r = await api.appeal(final.checkinId, disputeText.trim() || reason);
      setStatus(r.note);
      setStep("review");
    } catch (e) { setStatus(errText(e)); }
    finally { setBusy(false); }
  };

  const dispute = async () => {
    if (!goal || !milestone) return;
    if (disputeText.trim().length < 10) return setStatus("Tell us a little more about what was wrong.");
    setBusy(true);
    try {
      const r = await api.openDispute(goal.id, milestone.index, `${reason}. ${disputeText.trim()}`, final?.checkinId);
      if (r.txKindBytes) {
        setStatus("A Google popup may appear so you can approve the dispute hold.");
        const signedTx = await sponsorSignExecute(r.txKindBytes);
        await api.confirmDispute(r.dispute.id, signedTx.digest);
      }
      setStatus(r.note);
      setStep("review");
    } catch (e) { setStatus(errText(e)); }
    finally { setBusy(false); }
  };

  const share = async () => {
    if (!goal) return;
    try {
      const { card } = await api.shareCard(goal.id);
      const text = `${card.headline}. ${card.tagline}`;
      await navigator.clipboard?.writeText(text);
      setStatus("Copied. Paste it anywhere to share.");
    } catch (e) { setStatus(errText(e)); }
  };

  const face = <img className="lofi-face" src={logo} alt="Lofi" />;
  const to = (label: string, className?: string) => onBack
    ? <button className={className} onClick={onBack}>{label}</button>
    : <Link className={className} href={`/books/${book.slug}/read${goalId ? `?goal=${goalId}` : ""}`}>{label}</Link>;
  const back = to("Back to book");
  const campName = milestone && goal
    ? milestone.index === goal.milestones.length - 1 ? "the summit" : `Camp ${milestone.index + 1}`
    : "Camp 1";
  const climb = (sourceGoal: Goal | null, mountainState = sourceGoal?.mountain) => sourceGoal && mountainState ? (
    <Climb
      pages={sourceGoal.totalPages}
      end={sourceGoal.goalEnd}
      milestones={sourceGoal.milestones}
      trailPercent={mountainState.trailPercent}
      pagesCounted={mountainState.pagesCounted}
      totalPages={mountainState.totalPages}
      animateFromPercent={prePassTrail}
    />
  ) : face;

  if (!goalId) return (
    <div id="ck"><div id="ckb">
      {face}<h3>Check-in with Lofi</h3>
      <p>Check-ins belong to a goal. Set a goal on {book.title}, read to your first camp, and Lofi will meet you there.</p>
      <div className="acts"><Link className="go" href={`/books/${book.slug}/goal`}>Set a goal <i>→</i></Link>{back}</div>
    </div></div>
  );

  return (
    <div id="ck"><div id="ckb">
      {(step === "ask" || step === "grading") && (
        <div className="ckbar">{to("← End check-in")}<button onClick={() => setStep("intro")}>↻ Restart</button></div>
      )}
      {step === "intro" && (<>
        {face}<h3>Check-in with Lofi</h3>
        {goal?.judgePreview && <p className="demo"><b>Judge preview</b> · Test money is fake</p>}
        <p>Questions about the pages you just read, one at a time. One hint per question. The book stays closed and pasting is off. Pass mark is 60 percent, scored on the server.</p>
        {milestone && <p>{dollars(milestone.shareMicro)} of test money rides on {campName}. Test money is fake.</p>}
        <p>Your answers are sent to the AI provider to score. On the free tier the provider may use prompts to improve its service, so keep personal details out of answers. Voice recordings are sent the same way to transcribe and score, and are not kept here after upload.</p>
        <div className="acts">
          <button className="go" disabled={busy} onClick={() => void begin(true)}>Begin with voice <i>→</i></button>
          <button disabled={busy} onClick={() => void begin(false)}>Type instead</button>
          {back}
        </div>
        <p role="status">{status}</p>
      </>)}
      {step === "ask" && checkin && (<>
        <p>Question {n + 1} of {Math.max(total, n + 1)} · <b>{clock(left)}</b></p>{face}<h4>{question}</h4>
        {checkin.checkin.mode === "practice" && <p>Practice mode: Lofi is not grading this.</p>}
        <p role="status">{status}</p>
        {transcript && <p>Lofi heard: “{transcript}”</p>}
        <textarea rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)} onPaste={(e) => { e.preventDefault(); setStatus("Pasting is off during a check-in."); }} onDrop={(e) => e.preventDefault()} aria-label="Your answer" placeholder="Your answer" />
        <div className="acts">
          <button className="go" disabled={busy} onClick={() => void send()}>Send <i>→</i></button>
          <button disabled={busy} onClick={() => void hint()}>Hint</button>
          {voice
            ? <><button disabled={busy} onClick={() => void record()}>{recording ? "Stop and send" : "Record answer"}</button><button onClick={() => { setVoice(false); setStatus("Type your answer in your own words."); }}>Switch to typing</button></>
            : <button onClick={() => { setVoice(true); setStatus("Tap record when you are ready. Typing stays available."); }}>Use voice</button>}
        </div>
        <p><small>{checkin.note}</small></p>
      </>)}
      {step === "grading" && (<>{face}<h3>Lofi is checking</h3><div className="spin" /></>)}
      {step === "passed" && final && (<>
        {climb(final.goal, final.mountain)}<h3>You reached {campName === "the summit" ? "the summit" : campName}</h3>
        <p>{final.percent} percent. {final.payoutState === "practice-only" || final.mode === "practice"
          ? (final.practiceNote ?? "Practice pass. No share moves for a practice check-in.")
          : `${dollars(final.shareMicro)} of test money has been returned to you. Test money is fake.`}</p>
        {final.reasons.length > 0 && <ul>{final.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>}
        {final.onChain.explorer && <p><a href={final.onChain.explorer} target="_blank" rel="noreferrer">See it on the test network</a></p>}
        <div className="acts">{to("Continue reading →", "go")}<Link href="/dashboard">My climb</Link></div>
      </>)}
      {step === "pending" && (<>
        {climb(final?.goal ?? goal, final?.mountain ?? goal?.mountain)}<h3>You passed. Payout is catching up.</h3>
        <p>{final?.payoutNote ?? status ?? "Your share is not counted as returned yet. Do not redo the check-in."}</p>
        <p role="status">{status}</p>
        <div className="acts">
          <button className="go" disabled={busy} onClick={() => void retryPayout()}>Retry payout <i>→</i></button>
          <Link href="/dashboard">My climb</Link>
        </div>
      </>)}
      {step === "failed" && final && (<>
        {face}<h3>Not quite yet</h3>
        <p>{final.percent} percent. The pass mark is 60.</p>
        {final.reasons.length > 0 && <ul>{final.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>}
        {final.retryNote && <p>{final.retryNote}</p>}
        {goal && <p>Your final deadline is {fmtWhen(goal.finalDeadline)}. No money has moved.</p>}
        <div className="acts">{to("Reread →", "go")}<button onClick={() => setStep("dispute")}>Dispute this result</button></div>
      </>)}
      {step === "blocked" && (<>
        {face}<h3>Not yet</h3><p role="alert">{status}</p>
        <div className="acts">{to("Back to reading →", "go")}<Link href="/dashboard">My climb</Link></div>
      </>)}
      {step === "lost" && (<>
        {face}<h3>We lost the connection</h3><p>{status || "This does not count as a fail."}</p>
        <div className="acts"><button className="go" onClick={() => setStep("intro")}>Try again <i>→</i></button>{back}</div>
      </>)}
      {step === "dispute" && (<>
        {face}<h3>Dispute this result</h3><p>A person will review your answers. An open dispute holds settlement until it is reviewed, and a pass can still land meanwhile.</p>
        <div className="chips">{["My answer was right", "The question was unclear", "Voice misheard me", "Something else"].map((r) => <button key={r} aria-pressed={r === reason} onClick={() => setReason(r)}>{r}</button>)}</div>
        <h4>What happened?</h4>
        <textarea rows={4} value={disputeText} onChange={(e) => setDisputeText(e.target.value)} aria-label="What happened" />
        <p role="status">{status}</p>
        <div className="acts">
          <button className="go" disabled={busy} onClick={() => void dispute()}>Send dispute <i>→</i></button>
          <button disabled={busy} onClick={() => void appeal()}>Ask for a review instead</button>
          <button onClick={() => setStep(final ? "failed" : "intro")}>Cancel</button>
        </div>
      </>)}
      {step === "review" && (<>
        {face}<h3>Under review</h3><p>{status || "No money moves while it is being reviewed."}</p>
        <div className="acts">{to("Reread →", "go")}<Link href="/dashboard">My climb</Link></div>
      </>)}
      {step === "summit" && goal && (<>
        {climb(goal)}<h3>Summit reached!</h3>
        <p>You have earned the Summit badge for {goal.bookTitle}.</p>
        <div className="stats"><div><b>{goal.milestones.filter((m) => m.status === "passed").length}/{goal.milestones.length}</b>camps</div><div><b>{goal.pagesRead.length}</b>pages counted</div><div><b>{dollars(goal.returnedMicro)}</b>returned</div></div>
        <p>{goal.mountain?.lofiLine}</p>
        <div className="acts"><Link className="go" href="/library">Next book <i>→</i></Link><button onClick={() => void share()}>Share</button><Link href="/dashboard">My climb</Link></div>
        <p role="status">{status}</p>
      </>)}
      {step === "missed" && goal && (<>
        {face}<h3>The deadline passed</h3>
        <ul className="results">{goal.milestones.map((m, i) => <li key={m.index} className={m.status === "passed" ? "ok" : ""}><span>{i === goal.milestones.length - 1 ? "Summit" : `Camp ${i + 1}`}</span><b>{m.status}</b></li>)}</ul>
        <div className="stats two"><div><b>{dollars(goal.returnedMicro)}</b>returned to you</div><div><b>{dollars(goal.charityMicro)}</b>to the Lofi Foundation</div></div>
        <div className="acts"><Link className="go" href="/library">Start again <i>→</i></Link></div>
      </>)}
    </div></div>
  );
}

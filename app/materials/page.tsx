"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import Guide from "@/components/Guide";
import CheckIn from "@/components/CheckIn";
import DatePicker from "@/components/DatePicker";
import GoalFlow from "@/components/GoalFlow";
import Reader from "@/components/Reader";
import { api, errText, RIGHTS_CONFIRMATION_TEXT, type Club, type Material } from "@/frontend/api";
import { logo, type Book } from "@/frontend/data";
import { bookLengthShort, countLabel, iso, positive } from "@/frontend/format";
import { useMe } from "@/frontend/session";
import { suggestedCheckpointCount } from "@/frontend/checkpoints";

const asBook = (m: Material): Book => ({
  slug: m.id, title: m.title, author: "Your upload", theme: "", pages: Math.round(positive(m.totalPages)),
  minutes: positive(m.totalWords) ? Math.round(positive(m.totalWords) / 230) : 0, about: "", cover: logo, spine: "",
});

export default function Materials() {
  const me = useMe();
  const [list, setList] = useState<Material[] | null>(null);
  const [rightsText, setRightsText] = useState(RIGHTS_CONFIRMATION_TEXT);
  const [limits, setLimits] = useState<{ maxUploadBytes: number; ocrMaxPages: number } | null>(null);
  const [agree, setAgree] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<Material | null>(null);
  const [mode, setMode] = useState<"read" | "goal" | "check">("read");
  const [goalId, setGoalId] = useState<string | undefined>(undefined);
  const [milestone, setMilestone] = useState(0);
  const [step, setStep] = useState<"list" | "create" | "report" | "share">("list");
  const [target, setTarget] = useState<Material | null>(null);
  const [reason, setReason] = useState("I own this and didn’t allow it");
  const [details, setDetails] = useState("");
  const [days, setDays] = useState(["Mon", "Wed", "Fri"]);
  const [end, setEnd] = useState(iso(new Date(Date.now() + 28 * 86400000)));
  const [amount, setAmount] = useState<number>(10);
  const [perSession, setPerSession] = useState(15);
  const [expeditions, setExpeditions] = useState<Club[]>([]);

  const load = useCallback(() => {
    api.materials().then((r) => { setList(r.materials); setRightsText(r.rightsText); setLimits({ maxUploadBytes: r.maxUploadBytes, ocrMaxPages: r.ocrMaxPages }); })
      .catch((e) => setStatus(errText(e, "Your materials could not be loaded.")));
    api.expeditions().then((r) => setExpeditions(r.expeditions.filter((c) => c.inviteCode))).catch(() => {});
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    const s = me?.user.settings;
    if (!s) return;
    if (s.readingDays?.length) setDays(s.readingDays);
    if (s.sessionMinutes) setPerSession(Math.min(50, Math.max(5, Math.round(s.sessionMinutes / 2))));
    // Saved reading choices seed the setup once per account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.user.id]);

  if (reading) {
    const book = asBook(reading);
    const myGoal = goalId ?? me?.goals.find((g) => g.materialId === reading.id && g.status === "active")?.id;
    if (mode === "goal") return <GoalFlow materialId={reading.id} materialTitle={reading.title} materialPages={reading.totalPages}
      onRead={(id) => { setGoalId(id); setMode("read"); }} />;
    if (mode === "check") return <CheckIn book={book} goalId={myGoal} milestoneIndex={milestone} onBack={() => setMode("read")} />;
    return <Reader book={book} materialId={reading.id} goalId={myGoal}
      onExit={() => { setReading(null); load(); }}
      onCheck={(id, m) => { setGoalId(id); setMilestone(m); setMode("check"); }} />;
  }

  const choose = async (file?: File) => {
    if (!file) return;
    if (!agree) return setStatus("Tick the box to confirm you can share this file.");
    setBusy(true);
    setStatus("Uploading and reading your file. Scanned PDFs can take a while…");
    try {
      const r = await api.uploadMaterial(file, { rightsConfirmation: true });
      setStatus(`${r.note}${r.material.ocrNote ? ` ${r.material.ocrNote}` : ""}`);
      setAgree(false);
      load();
    } catch (e) {
      setStatus(errText(e, "That file could not be read. Use a PDF, EPUB, DOCX or text file without a password or copy protection."));
    } finally { setBusy(false); }
  };
  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    try { setStatus(await fn()); setStep("list"); load(); }
    catch (e) { setStatus(errText(e)); }
    finally { setBusy(false); }
  };

  return (
    <AppShell>
      {step === "list" && (<>
        <h3>My materials</h3><Guide>Bring your own reading. I’ll climb it with you.</Guide>
        <p>Uploads are stored encrypted. Only you, and members of a group you share with, can open them.</p>
        <label className="agree"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> {rightsText}</label>
        <label className="pick">{busy ? "Working…" : agree ? "Choose a PDF, EPUB, DOCX or text file" : "Tick the box to upload"}
          <input type="file" accept=".pdf,.epub,.docx,.txt,.md" hidden disabled={!agree || busy} onChange={(e) => { const f=e.target.files?.[0]; e.target.value=""; void choose(f); }} /></label>
        {limits && <p>Up to {Math.floor(limits.maxUploadBytes / 1024 / 1024)}MB per file. Scanned PDFs are read with text recognition up to {limits.ocrMaxPages} pages.</p>}
        <p role="status">{status}</p>
        {list === null ? <p>Loading your materials…</p> : list.map((m) => (
          <div className="row matrow" key={m.id}>
            <span><b>{m.title}</b>{bookLengthShort(m.totalPages, positive(m.totalWords) ? positive(m.totalWords) / 230 : 0) ? ` · ${bookLengthShort(m.totalPages, positive(m.totalWords) ? positive(m.totalWords) / 230 : 0)}` : ""}{m.isOwner ? "" : " · shared with you"}{m.status !== "active" ? ` · ${m.status}` : ""}
              {m.ocrNote && <><br /><small>{m.ocrNote}</small></>}
              <br /><small>{m.storage}</small></span>
            <span className="acts2">
              <button onClick={() => { setMode("read"); setGoalId(undefined); setReading(m); }}>Read</button>
              <button onClick={() => { setMode("goal"); setReading(m); }}>Set a goal</button>
              {m.isOwner && <button onClick={() => { setTarget(m); setStep("create"); }}>Create group</button>}
              {m.isOwner && <button onClick={() => { setTarget(m); setStep("share"); }}>Share</button>}
              <a href={api.materialDownloadUrl(m.id)}>Download</a>
              <button onClick={() => { setTarget(m); setStep("report"); }}>Report</button>
              {m.isOwner && <button disabled={busy} onClick={() => void run(async () => (await api.removeMaterial(m.id)).note)}>Remove</button>}
            </span>
          </div>
        ))}
        {list !== null && !list.length && <p>Nothing uploaded yet. Add a PDF or EPUB to read it here, on your own or with classmates.</p>}
        <div className="acts"><Link href="/expeditions">My expeditions</Link></div>
      </>)}
      {step === "create" && target && (<>
        <h3>Create a group</h3><p>{target.title}</p>
        <p>Each member locks their own pledge. One person missing does not affect anyone else’s money. Unfinished shares go to the real Lofi Foundation address. This is testnet, so test money is fake and no real value reaches the foundation in this demo.</p>
        <h4>Reading days</h4>
        <div className="chips">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <button key={d} aria-pressed={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>{d}</button>
        ))}</div>
        <h4>Final deadline</h4>
        <DatePicker value={end} min={iso(new Date(Date.now() + 86400000))} onChange={setEnd} />
        <h4>Pages per session: <b>{perSession}</b></h4>
        <input type="range" min={5} max={50} step={5} value={perSession} onChange={(e) => setPerSession(+e.target.value)} aria-label="Pages per session" />
        <h4>Pledge each (test dollars)</h4>
        <div className="chips">{([5, 10, 20, 50] as const).map((v) => <button key={v} aria-pressed={amount === v} onClick={() => setAmount(v)}>${v}</button>)}</div>
        <label>Or your own amount in test dollars <input type="number" min={1} step={1} value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} aria-label="Pledge amount in test dollars" /></label>
        <p>{suggestedCheckpointCount({ pages: target.totalPages || 40, perSession, readingDaysPerWeek: days.length, durationDays: Math.max(1, Math.round((+new Date(`${end}T12:00`) - Date.now()) / 86400000)), pledgeDollars: amount })} checkpoints on this mountain. They adjust with pace, days, end date and pledge.</p>
        <p role="status">{status}</p>
        <div className="acts">
          <button className="go" disabled={busy || !days.length} onClick={() => void run(async () => {
            const r = await api.createExpedition({
              materialId: target.id, name: `${target.title} climbers`, pledgeDollars: amount,
              pagesPerSession: perSession, days, endDate: new Date(`${end}T12:00`).toISOString(), milestoneCount: suggestedCheckpointCount({ pages: target.totalPages || 40, perSession, readingDaysPerWeek: days.length, durationDays: Math.max(1, Math.round((+new Date(`${end}T12:00`) - Date.now()) / 86400000)), pledgeDollars: amount }),
            });
            return `Group created. Invite code: ${r.expedition.inviteCode ?? "see Expeditions"}. Open Expeditions to invite classmates and lock your pledge.`;
          })}>Create group <i>→</i></button>
          <button onClick={() => setStep("list")}>Cancel</button>
        </div>
      </>)}
      {step === "share" && target && (<>
        <h3>Share with a group</h3><p>{target.title}</p>
        {expeditions.length === 0 ? <p>You are not in an expedition yet. Create a group first.</p> :
          expeditions.map((c) => (
            <div className="row" key={c.id}><span><b>{c.name}</b>{countLabel(c.memberCount, "climber") ? ` · ${countLabel(c.memberCount, "climber")}` : ""}</span>
              <button disabled={busy} onClick={() => void run(async () => (await api.shareMaterial(target.id, c.id)).note)}>Share</button></div>
          ))}
        <p role="status">{status}</p>
        <div className="acts"><button onClick={() => setStep("list")}>Back</button></div>
      </>)}
      {step === "report" && target && (<>
        <h3>Report a file</h3><p>{target.title}</p>
        <div className="chips">{["I own this and didn’t allow it", "Harmful or abusive content", "Exam or private material", "Something else"].map((r) => <button key={r} aria-pressed={r === reason} onClick={() => setReason(r)}>{r}</button>)}</div>
        <textarea rows={4} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Details (optional)" aria-label="Report details" />
        <p role="status">{status}</p>
        <div className="acts">
          <button className="go" disabled={busy} onClick={() => void run(async () => (await api.reportMaterial(target.id, `${reason}. ${details.trim()}`)).note)}>Send report <i>→</i></button>
          <button onClick={() => setStep("list")}>Cancel</button>
        </div>
      </>)}
    </AppShell>
  );
}

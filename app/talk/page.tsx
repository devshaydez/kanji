"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import BookCover from "@/components/BookCover";
import Guide from "@/components/Guide";
import { api, errStatus, errText, type TalkPace, type TalkReply } from "@/frontend/api";
import { coverFor, logo, type Book } from "@/frontend/data";
import { fmt } from "@/frontend/format";

type Msg = { role: "reader" | "lofi"; text: string };
const QUICK = ["I'm falling behind", "I can't focus", "Suggest a book", "Plan my pace"];

export default function AskLofi() {
  const [messages, setMessages] = useState<Msg[] | null>(null);
  const [pace, setPace] = useState<TalkPace | null>(null);
  const [suggested, setSuggested] = useState<TalkReply["suggestedBooks"]>([]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.talkHistory()
      .then((r) => { setMessages(r.messages); setPace(r.pace); })
      .catch((e) => { setMessages([]); setError(errText(e, "Ask Lofi could not load.")); });
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, typing]);

  const apply = (out: TalkReply) => {
    setMessages((m) => [...(m ?? []), { role: "lofi", text: out.reply }]);
    if (out.pace) setPace(out.pace);
    if (out.suggestedBooks.length) setSuggested(out.suggestedBooks);
  };
  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || typing) return;
    setInput(""); setError(""); setLimit(false);
    setMessages((m) => [...(m ?? []), { role: "reader", text }]);
    setTyping(true);
    try { apply(await api.talk(text)); }
    catch (e) {
      if (errStatus(e) === 429) setLimit(true);
      else setError(errText(e, "Lofi could not answer just now."));
      setInput(text);
    } finally { setTyping(false); }
  };
  const toggleVoice = async () => {
    if (recording) { recorder.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (e) => chunks.current.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks.current, { type: rec.mimeType || "audio/webm" });
        setTyping(true); setError("");
        try {
          const out = await api.talkVoice(blob);
          setMessages((m) => [...(m ?? []), { role: "reader", text: out.transcript }]);
          apply(out);
        } catch (e) {
          if (errStatus(e) === 429) setLimit(true);
          else setError(errText(e, "Lofi could not hear that just now."));
        } finally { setTyping(false); }
      };
      recorder.current = rec;
      rec.start();
      setRecording(true);
    } catch { setError("Microphone is not available here. Type instead."); }
  };

  return (
    <AppShell>
      <h3>Ask Lofi</h3>
      <Guide>Ask me about your reading, your pace, or your next book. That is my whole mountain.</Guide>
      <div className="chips">
        {QUICK.map((q) => <button key={q} onClick={() => send(q)} disabled={typing}>{q}</button>)}
      </div>
      {pace && (
        <div className="pacecard">
          <b>Your pace: {pace.bookTitle}</b>
          <span>{pace.pagesCounted} of {pace.totalPages} pages counted · {pace.milestonesPassed} of {pace.milestonesTotal} checkpoints passed</span>
          <span>{pace.pagesLeft} pages left · about {pace.pagesPerDay} pages a day to finish by {fmt(new Date(pace.finishDate))}</span>
        </div>
      )}
      <div className="talkchat" aria-live="polite">
        {messages === null && <p>Lofi is putting the kettle on…</p>}
        {messages !== null && messages.length === 0 && (
          <p className="talkhint">No chat yet. Tap a button above, or tell me where your reading feels heavy.</p>
        )}
        {(messages ?? []).map((m, i) => (
          <div key={i} className={m.role === "lofi" ? "talkmsg lofi" : "talkmsg reader"}>
            {m.role === "lofi" && <img src={logo} alt="" />}
            <p>{m.text}</p>
          </div>
        ))}
        {typing && <div className="talkmsg lofi"><img src={logo} alt="" /><p>Lofi is thinking…</p></div>}
        <div ref={endRef} />
      </div>
      {suggested.length > 0 && (
        <div className="talkbooks">
          {suggested.map((b) => {
            const book: Book = { slug: b.id, title: b.title, author: b.author, theme: b.category, pages: b.approxPages, minutes: 0, about: "", cover: coverFor(b.id), spine: "#4b3f8f" };
            return (
              <div className="talkbook" key={b.id}>
                <BookCover book={book} />
                <small><b>{b.title}</b><br />{b.author} · about {b.approxPages} pages</small>
                <Link className="go" href={`/books/${b.id}/goal`}>Set a goal <i>→</i></Link>
              </div>
            );
          })}
        </div>
      )}
      {limit && <p role="alert">You have reached the Ask Lofi limit for this hour. Rest, read a little, and come back soon.</p>}
      {error && <p role="alert">{error} <button onClick={() => input && send(input)}>Retry</button></p>}
      <div className="talkbar">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") send(input); }}
          placeholder="Ask about your reading…"
          aria-label="Ask Lofi"
          maxLength={2000}
        />
        <button onClick={toggleVoice} aria-pressed={recording}>{recording ? "Stop" : "Voice"}</button>
        <button className="go" onClick={() => send(input)} disabled={typing || !input.trim()}>Send <i>→</i></button>
      </div>
      <p><small>Lofi only talks reading and this app, and cannot pass check-ins or move money. Your messages go to the AI provider to answer; on the free tier the provider may use prompts to improve its service, so no personal details.</small></p>
    </AppShell>
  );
}

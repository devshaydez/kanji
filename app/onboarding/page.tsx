"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, errText } from "@/frontend/api";
import { hero } from "@/frontend/data";
import { loadMe, useMe } from "@/frontend/session";

type Key = "genre" | "days" | "length" | "reminder";

export default function Onboarding() {
  const router = useRouter();
  const me = useMe();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  // Every pick is saved to the account through the API, so settings
  // shows the same choices on any device. Nothing lives in localStorage.
  const [picked, setPicked] = useState<Record<Key, string[]>>({ genre: [], days: [], length: ["20 min"], reminder: ["Evening"] });
  const [genres, setGenres] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  useEffect(() => { if (me?.user.name) setName(me.user.name); }, [me?.user.name]);
  useEffect(() => {
    api.books().then((r) => setGenres(r.categories)).catch(() => setGenres([]));
  }, []);
  useEffect(() => {
    const s = me?.user.settings;
    if (!s) return;
    setPicked({
      genre: s.readingGenres ?? [],
      days: s.readingDays ?? [],
      length: [`${s.sessionMinutes ?? 20} min`],
      reminder: [s.reminders ? (s.reminderTime < "12:00" ? "Morning" : s.reminderTime < "17:00" ? "Afternoon" : "Evening") : "None"],
    });
  }, [me?.user.id]);
  const chips = (key: Key, list: string[], single = false) => (
    <div className="chips">
      {list.map((v) => (
        <button key={v} aria-pressed={picked[key].includes(v)} onClick={() => setPicked({ ...picked, [key]: single ? [v] : picked[key].includes(v) ? picked[key].filter((x) => x !== v) : [...picked[key], v] })}>{v}</button>
      ))}
    </div>
  );
  const save = async () => {
    const reminder = picked.reminder[0] ?? "Evening";
    try {
      await api.updateSettings({
        ...(name.trim() ? { name: name.trim() } : {}),
        settings: {
          reminders: reminder !== "None",
          reminderTime: reminder === "Morning" ? "08:00" : reminder === "Afternoon" ? "14:00" : "19:00",
          readingGenres: picked.genre,
          readingDays: picked.days,
          sessionMinutes: Number.parseInt(picked.length[0] ?? "20", 10) || 20,
          onboardingCompleted: true,
        },
      });
      await loadMe(true);
      setStatus("");
    } catch (e) {
      setStatus(errText(e, "Your choices could not be saved. Try again."));
      throw e;
    }
  };
  const next = async () => {
    if (step === 0 && !name.trim()) { setStatus("Set your name so Lofi knows what to call you."); return; }
    setStatus("");
    if (step === 3) { try { await save(); router.push("/dashboard"); } catch {} }
    else setStep(step + 1);
  };
  return (
    <div id="ob">
      <div className="art" style={{ backgroundImage: `url(${hero})` }} />
      <div className="f"><div>
        <div className="bar">{[0, 1, 2, 3].map((i) => <i key={i} className={i <= step ? "on" : ""} />)}</div>
        {step === 0 && (<>
          <h3>Set your name</h3>
          <p>What should Lofi call you on the climb?</p>
          <h4>Your name</h4><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" autoComplete="name" />
        </>)}
        {step === 1 && (<>
          <h3>What do you like to read?</h3>
          <h4>Favourite genres</h4>{genres.length ? chips("genre", genres) : <p>Loading genres from the library…</p>}
        </>)}
        {step === 2 && (<>
          <h3>When do you read?</h3>
          <h4>Reading days</h4>{chips("days", ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])}
          <h4>Usual session</h4>{chips("length", ["10 min", "20 min", "30 min", "45 min"], true)}
          <h4>Reminder</h4>{chips("reminder", ["Morning", "Afternoon", "Evening", "None"], true)}
        </>)}
        {step === 3 && (<>
          <h3>How your pledge works</h3>
          <ul>
            <li>You lock test money on one book, split across its milestones. Test money is fake, it has no real value.</li>
            <li>Pass a milestone’s check-in and its share is returned.</li>
            <li>You can cancel in the first 24 hours for a full refund if nothing has passed.</li>
            <li>Shares not passed by the final deadline go to the real Lofi Foundation address. Testnet money is fake, so no real value reaches the foundation in this demo. There is no LOFI token.</li>
          </ul>
          <h4>AI and your data</h4>
          <p>AI asks the check-in questions and grades your answers. Answers are sent to the AI provider to score, and on the free tier the provider may use prompts to improve its service, so keep personal details out. The chat is saved encrypted, and you can ask for a human review.</p>
        </>)}
        <p role="status">{status}</p>
        <div className="acts">
          <button className="go" onClick={() => void next()}>{step === 3 ? "I agree" : "Next"} <i>→</i></button>
          {step > 0 && <button onClick={() => setStep(step - 1)}>Back</button>}
          {step > 0 && step < 3 && <button onClick={() => setStep(step + 1)}>Skip</button>}
        </div>
      </div></div>
    </div>
  );
}

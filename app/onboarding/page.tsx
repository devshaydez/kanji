"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/frontend/api";
import { hero } from "@/frontend/data";
import { useStored } from "@/frontend/prefs";
import { loadMe, useMe } from "@/frontend/session";

type Key = "genre" | "days" | "length" | "reminder";

export default function Onboarding() {
  const router = useRouter();
  const me = useMe();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  // Genre, days and session length are harmless UI preferences. The name
  // and the reminder choice are saved to the account through the API.
  const [picked, setPicked] = useStored<Record<Key, string[]>>("onboarding", { genre: [], days: [], length: ["20 min"], reminder: ["Evening"] });
  useEffect(() => { if (me?.user.name) setName(me.user.name); }, [me?.user.name]);
  const chips = (key: Key, list: string[], single = false) => (
    <div className="chips">
      {list.map((v) => (
        <button key={v} aria-pressed={picked[key].includes(v)} onClick={() => setPicked({ ...picked, [key]: single ? [v] : picked[key].includes(v) ? picked[key].filter((x) => x !== v) : [...picked[key], v] })}>{v}</button>
      ))}
    </div>
  );
  const save = async () => {
    try {
      await api.updateSettings({
        ...(name.trim() ? { name: name.trim() } : {}),
        settings: { reminders: picked.reminder[0] !== "None" },
      });
      await loadMe(true);
    } catch {}
  };
  const next = async () => {
    if (step === 2) { await save(); router.push("/library"); }
    else setStep(step + 1);
  };
  return (
    <div id="ob">
      <div className="art" style={{ backgroundImage: `url(${hero})` }} />
      <div className="f"><div>
        <div className="bar">{[0, 1, 2].map((i) => <i key={i} className={i <= step ? "on" : ""} />)}</div>
        {step === 0 && (<>
          <h3>What do you like to read?</h3>
          <h4>Your name</h4><input value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name" />
          <h4>Favourite genres</h4>{chips("genre", ["Fiction", "Fantasy", "Mystery", "Romance", "History", "Science", "Self-growth"])}
        </>)}
        {step === 1 && (<>
          <h3>When do you read?</h3>
          <h4>Reading days</h4>{chips("days", ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])}
          <h4>Usual session</h4>{chips("length", ["10 min", "20 min", "30 min", "45 min"], true)}
          <h4>Reminder</h4>{chips("reminder", ["Morning", "Afternoon", "Evening", "None"], true)}
        </>)}
        {step === 2 && (<>
          <h3>How your pledge works</h3>
          <ul>
            <li>You lock test money on one book, split across its milestones. Test money is fake, it has no real value.</li>
            <li>Pass a milestone’s check-in and its share is returned.</li>
            <li>You can cancel in the first 24 hours for a full refund if nothing has passed.</li>
            <li>Shares not passed by the final deadline go to the Lofi Foundation. The receiving address is a labelled placeholder until the Lofi team confirms the real one. There is no LOFI token.</li>
          </ul>
          <h4>AI and your data</h4>
          <p>AI asks the check-in questions and grades your answers. Answers are sent to the AI provider to score, and on the free tier the provider may use prompts to improve its service, so keep personal details out. The chat is saved encrypted, and you can ask for a human review.</p>
        </>)}
        <div className="acts">
          <button className="go" onClick={() => void next()}>{step === 2 ? "I agree" : "Next"} <i>→</i></button>
          {step > 0 && <button onClick={() => setStep(step - 1)}>Back</button>}
          {step < 2 && <button onClick={() => void next()}>Skip</button>}
        </div>
      </div></div>
    </div>
  );
}

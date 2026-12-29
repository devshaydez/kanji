"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import Guide from "@/components/Guide";
import { api, errText, type UserSettings } from "@/frontend/api";
import { resetEnoki } from "@/frontend/enoki";
import { loadMe, returnTo, setMe, signOut, useMe } from "@/frontend/session";
import { disablePush, enablePush, hasPushSubscription, isIosNotInstalled } from "@/frontend/push";

const reminderLines = [
  ["readingDay", "Reading day", "Psst. It’s a reading day. I saved you a warm spot."],
  ["milestoneDue", "Milestone due", "Camp is close. A few more pages and we’re there."],
  ["deadlineSoon", "24 hours left", "Lofi’s waiting at camp."],
  ["moneyReturned", "Money returned", "You did it. Your share is on its way back."],
] as const;

export default function Settings() {
  const router = useRouter();
  const me = useMe();
  const [name, setName] = useState("");
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [status, setStatus] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [telegram, setTelegram] = useState<{ configured: boolean; connected: boolean } | null>(null);
  const [pushOn, setPushOn] = useState(false);
  useEffect(() => {
    api.settings().then(async (r) => {
      setName(r.name); setSettings(r.settings);
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (timezone && timezone !== r.settings.timezone) {
        const saved = await api.updateSettings({ settings: { timezone } });
        setSettings(saved.settings);
      }
    }).catch((e) => setStatus(errText(e, "Settings could not be loaded.")));
    api.telegram().then(setTelegram).catch(() => setTelegram({ configured: false, connected: false }));
    void hasPushSubscription().then(setPushOn);
  }, []);
  const patch = async (p: { name?: string; settings?: Partial<UserSettings> }) => {
    setBusy(true);
    try {
      const r = await api.updateSettings(p);
      setName(r.name); setSettings(r.settings); setStatus("Saved.");
      await loadMe(true);
    } catch (e) { setStatus(errText(e)); } finally { setBusy(false); }
  };
  const row = (label: string, on: boolean, fn: () => void, line?: string) => (
    <div className="row" key={label}><span><b>{label}</b>{line && <><br /><small>“{line}”</small></>}</span>
      <button className="switch" role="switch" aria-checked={on} aria-label={label} disabled={busy} onClick={fn} /></div>
  );
  return (
    <AppShell>
      <h3>Settings</h3><Guide>Set up camp your way.</Guide>
      {settings === null ? <p>Loading settings…</p> : (<>
        <h4>Profile</h4>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" />
        <div className="acts"><button disabled={busy || !name.trim()} onClick={() => void patch({ name: name.trim() })}>Save name</button></div>
        {me?.user.demo && <p>Demo account. Test money is fake.</p>}
        <h4>Reminders from Lofi</h4>
        {row("Reminders", pushOn, async () => {
          setBusy(true);
          try {
            if (!pushOn) {
              const note = await enablePush();
              setPushOn(true);
              setStatus(note);
            } else {
              const note = await disablePush();
              setPushOn(false);
              setStatus(note);
            }
          } catch (e) { setStatus(errText(e)); } finally { setBusy(false); }
        })}
        {isIosNotInstalled() && <p>On iPhone, tap Share, then Add to Home Screen. Open Kanji from your home screen to turn reminders on.</p>}
        <div className="acts"><button disabled={busy} onClick={async () => {
          setBusy(true);
          try { const r = await api.testPush(); setStatus(r.note); }
          catch (e) { setStatus(errText(e)); } finally { setBusy(false); }
        }}>Send test notification</button></div>
        {reminderLines.map(([key, label, line]) => row(label, settings.reminderKinds[key], () => void patch({ settings: { reminderKinds: { ...settings.reminderKinds, [key]: !settings.reminderKinds[key] } } }), line))}
        <div className="row"><span><b>Telegram</b><br /><small>{telegram?.connected ? "Connected. Lofi nudges you there. Send /stop in Telegram any time." : telegram?.configured ? "Get Lofi's nudges in Telegram, in your local time." : "Telegram reminders are being set up."}</small></span>
          {telegram?.connected
            ? <span className="acts2" style={{ flexWrap: "wrap", justifyContent: "flex-end" }}><button disabled={busy} onClick={async () => { setBusy(true); try { const r = await api.testTelegram(); setStatus(r.note); } catch (e) { setStatus(errText(e)); } finally { setBusy(false); } }}>Send test Telegram</button><button disabled={busy} onClick={async () => { setBusy(true); try { const r = await api.disconnectTelegram(); setTelegram({ configured: true, connected: false }); setStatus(r.note); } catch (e) { setStatus(errText(e)); } finally { setBusy(false); } }}>Disconnect</button></span>
            : <button disabled={busy || !telegram?.configured} onClick={async () => { setBusy(true); try { const r = await api.connectTelegram(); setStatus(r.note); window.open(r.link, "_blank", "noopener"); } catch (e) { setStatus(errText(e)); } finally { setBusy(false); } }}>Connect Telegram</button>}
        </div>
        <h4>Reading</h4>
        <p>
          {settings.readingGenres.length ? `Genres: ${settings.readingGenres.join(", ")}. ` : "No favourite genres saved yet. "}
          {settings.readingDays.length ? `Reading days: ${settings.readingDays.join(", ")}. ` : ""}
          Usual session: {settings.sessionMinutes} minutes. Reminder time: {settings.reminderTime}.
        </p>
        <div className="chips" aria-label="Reading days">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <button key={d} aria-pressed={settings.readingDays.includes(d)} disabled={busy} onClick={() => void patch({ settings: { readingDays: settings.readingDays.includes(d) ? settings.readingDays.filter((x) => x !== d) : [...settings.readingDays, d] } })}>{d}</button>
          ))}
        </div>
        <div className="chips" aria-label="Usual session length">
          {[10, 20, 30, 45].map((m) => (
            <button key={m} aria-pressed={settings.sessionMinutes === m} disabled={busy} onClick={() => void patch({ settings: { sessionMinutes: m } })}>{m} min</button>
          ))}
        </div>
        {row("Extra answer time", settings.longerCheckinTime, () => void patch({ settings: { longerCheckinTime: !settings.longerCheckinTime } }))}
        {row("Cream paper", !settings.darkReader, () => void patch({ settings: { darkReader: !settings.darkReader } }))}
        {row("Leaderboard", settings.leaderboardOptIn, () => void patch({ settings: { leaderboardOptIn: !settings.leaderboardOptIn } }))}
        <div className="row"><b>Text size</b><span className="acts2">
          <button disabled={busy} onClick={() => void patch({ settings: { fontSize: Math.max(15, settings.fontSize - 1) } })}>Smaller</button>
          <b>{settings.fontSize}</b>
          <button disabled={busy} onClick={() => void patch({ settings: { fontSize: Math.min(26, settings.fontSize + 1) } })}>Larger</button>
        </span></div>
        <h4>Test money</h4>
        <p>Test money is fake, it has no real value.</p>
        <div className="acts"><button disabled={busy} onClick={async () => {
          setBusy(true);
          try { const r = await api.faucet(); setStatus(String(r.note ?? "Test money sent to your account.")); }
          catch (e) { setStatus(errText(e)); } finally { setBusy(false); }
        }}>Send me test money</button></div>
        <h4>Privacy</h4>
        <p>Group members see your progress, never your money or chat answers. <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></p>
        <p role="status">{status}</p>
        <div className="acts">
          <button onClick={async () => { resetEnoki(); await signOut(); returnTo("/settings"); router.push("/signin"); }}>Sign out</button>
          <button disabled={busy} onClick={async () => {
            if (!sure) return setSure(true);
            setBusy(true);
            try {
              const r = await api.deleteMyData();
              setStatus(r.note);
              resetEnoki(); setMe(null);
              router.push("/");
            } catch (e) { setStatus(errText(e)); } finally { setBusy(false); }
          }}>{sure ? "Tap again to delete everything" : "Delete my data"}</button>
        </div>
        {sure && <p>Deleting removes your Kanji data here. Anything already recorded on the public test network cannot be deleted and stays there.</p>}
      </>)}
    </AppShell>
  );
}

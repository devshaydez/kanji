"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import Guide from "@/components/Guide";
import { api, errText, type UserSettings } from "@/frontend/api";
import { resetEnoki } from "@/frontend/enoki";
import { useStored } from "@/frontend/prefs";
import { loadMe, returnTo, setMe, signOut, useMe } from "@/frontend/session";

const reminderLines = [
  ["Reading day", "Psst. It’s a reading day. I saved you a warm spot."],
  ["Milestone due", "Camp is close. A few more pages and we’re there."],
  ["24 hours left", "Lofi’s waiting at camp."],
  ["Money returned", "You did it. Your share is on its way back."],
] as const;

export default function Settings() {
  const router = useRouter();
  const me = useMe();
  const [name, setName] = useState("");
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [status, setStatus] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  // Reminder preview toggles are a harmless UI preference; the account
  // reminder switch below is the one saved through the API.
  const [preview, setPreview] = useStored<Record<string, boolean>>("reminder-previews", {});
  useEffect(() => {
    api.settings().then((r) => { setName(r.name); setSettings(r.settings); })
      .catch((e) => setStatus(errText(e, "Settings could not be loaded.")));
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
        {row("Reminders", settings.reminders, () => void patch({ settings: { reminders: !settings.reminders } }))}
        {reminderLines.map(([label, line]) => row(label, preview[label] !== false, () => setPreview({ ...preview, [label]: preview[label] === false }), line))}
        <h4>Reading</h4>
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

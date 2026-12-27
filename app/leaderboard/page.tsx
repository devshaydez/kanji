"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { api, errText } from "@/frontend/api";
import { loadMe, useMe } from "@/frontend/session";

export default function Leaderboard() {
  const me = useMe();
  const [rows, setRows] = useState<{ name: string; streak: number; badges: number }[] | null>(null);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");
  const joined = Boolean(me?.user.settings.leaderboardOptIn);
  const load = useCallback(() => {
    api.leaderboard().then((r) => { setRows(r.rows); setNote(r.note); })
      .catch((e) => setStatus(errText(e, "The leaderboard could not be loaded.")));
  }, []);
  useEffect(load, [load]);
  const toggle = async () => {
    try {
      await api.updateSettings({ settings: { leaderboardOptIn: !joined } });
      await loadMe(true);
      load();
    } catch (e) { setStatus(errText(e)); }
  };
  return (
    <AppShell showLogo>
      <Link href="/dashboard">← My climb</Link><h3>Leaderboard</h3>
      <p>Reading streaks only. No money, books or answers are shown. Joining is opt-in.</p>
      {rows === null ? <p>Loading streaks…</p> : rows.length === 0
        ? <p>Nobody is on the board yet. Join and your streak will show here.</p>
        : <ol className="board">{rows.map((r, i) => <li key={`${r.name}-${i}`}><span>{r.name}</span><b>{r.streak} days</b></li>)}</ol>}
      {note && <p><small>{note}</small></p>}
      <p role="status">{status}</p>
      <div className="acts"><button onClick={() => void toggle()}>{joined ? "Leave the leaderboard" : "Join"}</button></div>
    </AppShell>
  );
}

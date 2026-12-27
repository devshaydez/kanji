"use client";
import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import Guide from "@/components/Guide";
import { api, errText, type JournalNoteMeta } from "@/frontend/api";
import { fmtWhen } from "@/frontend/format";

export default function Journal() {
  const [notes, setNotes] = useState<JournalNoteMeta[] | null>(null);
  const [noteLabel, setNoteLabel] = useState("");
  const [open, setOpen] = useState<string | "new" | null>(null);
  const [opened, setOpened] = useState<(JournalNoteMeta & { text: string }) | null>(null);
  const [draft, setDraft] = useState({ title: "", text: "" });
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const load = useCallback(() => {
    api.journal().then((r) => { setNotes(r.notes); setNoteLabel(r.note); })
      .catch((e) => setStatus(errText(e, "Your journal could not be loaded.")));
  }, []);
  useEffect(load, [load]);
  const read = async (id: string) => {
    setOpen(id); setOpened(null); setSure(false);
    try { setOpened((await api.journalNote(id)).note); } catch (e) { setStatus(errText(e)); }
  };
  const save = async () => {
    setBusy(true);
    try {
      const r = await api.addJournalNote(draft.text.trim(), draft.title.trim() || undefined);
      setStatus(`Saved. ${r.storage}`);
      setDraft({ title: "", text: "" }); setOpen(null); load();
    } catch (e) { setStatus(errText(e)); } finally { setBusy(false); }
  };
  const exportAll = async () => {
    try {
      const r = await api.exportJournal();
      const text = r.notes.map((n) => `# ${n.title}\n${n.text ?? ""}`).join("\n\n");
      const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
      Object.assign(document.createElement("a"), { href: url, download: "kanji-journal.txt" }).click();
      URL.revokeObjectURL(url);
      setStatus("Journal exported.");
    } catch (e) { setStatus(errText(e)); }
  };
  return (
    <AppShell showLogo={open !== null}>
      {open === null && (<>
        <h3>Reading journal</h3><Guide>Save the lines you don’t want to lose.</Guide>
        <p>Lofi does not read your journal. Notes are encrypted and only your account can open them.</p>
        {notes === null ? <p>Loading your notes…</p> : !notes.length && <p>No notes yet. Write down a line or an idea you want to remember.</p>}
        <div className="acts">
          <button className="go" onClick={() => setOpen("new")}>{notes?.length ? "New note" : "Write your first note"} <i>→</i></button>
          {notes !== null && notes.length > 0 && <button onClick={() => void exportAll()}>Export journal</button>}
        </div>
        <p role="status">{status}</p>
        <div className="notes">{(notes ?? []).map((n) => (
          <button key={n.id} onClick={() => void read(n.id)}>
            <span className="note-mark" aria-hidden="true">{(n.title.trim()[0] ?? "N").toUpperCase()}</span>
            <span><b>{n.title}</b><small>{fmtWhen(n.createdAt)}</small></span>
          </button>
        ))}</div>
        {noteLabel && <p><small>{noteLabel}</small></p>}
      </>)}
      {open === "new" && (<>
        <h3>New note</h3>
        <input id="nt" placeholder="Title" aria-label="Title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        <textarea id="nx2" rows={8} placeholder="Your note" aria-label="Your note" value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
        <p role="status">{status}</p>
        <div className="acts">
          <button className="go" disabled={busy || !draft.text.trim()} onClick={() => void save()}>Save note <i>→</i></button>
          <button onClick={() => setOpen(null)}>Cancel</button>
        </div>
      </>)}
      {open !== null && open !== "new" && (<>
        <button onClick={() => { setOpen(null); setOpened(null); }}>← All notes</button>
        {!opened ? <p>Opening your note…</p> : (<>
          <h3>{opened.title}</h3>
          <p>{fmtWhen(opened.createdAt)}</p>
          <p className="note">{opened.text}</p>
          <p role="status">{status}</p>
          <div className="acts">
            <button disabled={busy} onClick={async () => {
              if (!sure) return setSure(true);
              setBusy(true);
              try {
                const r = await api.deleteJournalNote(opened.id);
                setStatus(r.note); setOpen(null); setOpened(null); load();
              } catch (e) { setStatus(errText(e)); } finally { setBusy(false); }
            }}>{sure ? "Tap again to delete" : "Delete note"}</button>
          </div>
        </>)}
      </>)}
    </AppShell>
  );
}

"use client";
import { useRef, useState } from "react";
import { iso } from "@/frontend/format";

export default function DatePicker({ value, min, onChange }: { value: string; min: string; onChange: (v: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [month, setMonth] = useState(() => new Date(`${value}T12:00`));
  const y = month.getFullYear(), m = month.getMonth();
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const length = new Date(y, m + 1, 0).getDate();
  return (
    <>
      <button className="pick" onClick={() => { setMonth(new Date(`${value}T12:00`)); dialog.current?.showModal(); }}>
        {new Date(`${value}T12:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
      </button>
      <dialog id="pk" ref={dialog} aria-label="Choose a date">
        <div id="pkb">
          <header>
            <h3>{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</h3>
            <button aria-label="Close" onClick={() => dialog.current?.close()}>✕</button>
          </header>
          <div className="cal">
            <button aria-label="Previous month" onClick={() => setMonth(new Date(y, m - 1, 1))}>←</button>
            <button aria-label="Next month" onClick={() => setMonth(new Date(y, m + 1, 1))}>→</button>
          </div>
          <div className="days">
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <small key={d}>{d}</small>)}
            {Array.from({ length: lead }, (_, k) => <span key={`e${k}`} />)}
            {Array.from({ length }, (_, k) => {
              const v = iso(new Date(y, m, k + 1));
              return <button key={v} disabled={v < min} aria-pressed={v === value} onClick={() => { onChange(v); dialog.current?.close(); }}>{k + 1}</button>;
            })}
          </div>
        </div>
      </dialog>
    </>
  );
}

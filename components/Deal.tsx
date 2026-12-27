"use client";
import { useState } from "react";

export default function Deal() {
  const [passed, setPassed] = useState([true, true, false, false]);
  const back = passed.filter(Boolean).length * 5;
  return (
    <section className="money">
      <h2>The deal</h2>
      <p>Pass and that share comes back. Miss the final deadline and the unfinished share goes to the Lofi Foundation. Test money is fake: try it with a $20 pledge.</p>
      <div className="ms">
        {passed.map((on, i) => (
          <button key={i} aria-pressed={on} onClick={() => setPassed(passed.map((v, k) => (k === i ? !v : v)))}>Milestone {i + 1}</button>
        ))}
      </div>
      <div className="split" aria-live="polite">
        <div><b>${back}</b>returned to you</div>
        <div><b>${20 - back}</b>to the Lofi Foundation</div>
      </div>
    </section>
  );
}

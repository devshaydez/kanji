"use client";
import { useState } from "react";
import { dollars } from "@/frontend/format";
import { useMe } from "@/frontend/session";

/**
 * The deal, live when the reader has an active goal: real milestone
 * states and real returned or at-risk shares from the API. Signed out,
 * it is a labelled example with the pledge and camp count the visitor
 * picks, never presented as their state.
 */
export default function Deal() {
  const me = useMe();
  const goal = me?.goals.find((g) => g.status === "active") ?? me?.goals[0];
  const [amount, setAmount] = useState<5 | 10 | 20>(20);
  const [camps, setCamps] = useState(4);
  const [passed, setPassed] = useState<boolean[]>([true, true, false, false]);

  if (goal) {
    const atRisk = goal.milestones
      .filter((m) => m.status !== "passed")
      .reduce((sum, m) => sum + m.shareMicro, 0);
    return (
      <section className="money">
        <h2>The deal</h2>
        <p>
          Your live climb on {goal.bookTitle}. Pass a camp and that share comes back.
          Miss the final deadline and unfinished shares go to the Lofi Foundation. Test money is fake.
        </p>
        <div className="ms">
          {goal.milestones.map((m, i) => (
            <button key={m.index} aria-pressed={m.status === "passed"} disabled>
              {i === goal.milestones.length - 1 ? "Summit" : `Milestone ${i + 1}`} · {m.status === "pending-payout" ? "payout pending" : m.status}
            </button>
          ))}
        </div>
        <div className="split" aria-live="polite">
          <div><b>{dollars(goal.returnedMicro)}</b>returned to you</div>
          <div><b>{dollars(atRisk)}</b>still on the trail</div>
        </div>
      </section>
    );
  }

  const shown = passed.slice(0, camps);
  const share = amount / camps;
  const back = shown.filter(Boolean).length * share;
  return (
    <section className="money">
      <h2>The deal</h2>
      <p>
        Example only. Pass and that share comes back. Miss the final deadline and the
        unfinished share goes to the Lofi Foundation. Test money is fake.
      </p>
      <div className="chips" aria-label="Example pledge">
        {([5, 10, 20] as const).map((v) => (
          <button key={v} aria-pressed={amount === v} onClick={() => setAmount(v)}>${v} pledge</button>
        ))}
        {[1, 2, 3, 4].map((v) => (
          <button key={v} aria-pressed={camps === v} onClick={() => setCamps(v)}>{v} camp{v === 1 ? "" : "s"}</button>
        ))}
      </div>
      <div className="ms">
        {shown.map((on, i) => (
          <button key={i} aria-pressed={on} onClick={() => setPassed(passed.map((v, k) => (k === i ? !v : v)))}>
            Milestone {i + 1} · ${share.toFixed(2)}
          </button>
        ))}
      </div>
      <div className="split" aria-live="polite">
        <div><b>${back.toFixed(2)}</b>returned to you</div>
        <div><b>${(amount - back).toFixed(2)}</b>to the Lofi Foundation</div>
      </div>
    </section>
  );
}

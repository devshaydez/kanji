"use client";
import { useEffect, useRef } from "react";
import { hero } from "@/frontend/data";

const cards = [
  { title: "Pick a book", text: "Choose one of the free books and set your end date.", size: "260%", at: "4% 42%", from: [-1, 0] },
  { title: "Pledge", text: "Lock test money on finishing it, split across milestones.", size: "240%", at: "58% 62%", from: [0, -1] },
  { title: "Read", text: "Read at your own pace. Only pages you spend time on are counted.", size: "420%", at: "55% 46%", from: [0, 1] },
  { title: "Chat with Lofi", text: "Talk through what you read. Pass and that share comes back.", size: "300%", at: "72% 68%", from: [1, 0] },
];

export default function Story() {
  const story = useRef<HTMLElement>(null);
  const run = useRef<HTMLHeadingElement>(null);
  const items = useRef<(HTMLElement | null)[]>([]);
  const drag = useRef(cards.map(() => ({ x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0, held: false })));
  useEffect(() => {
    let frame = 0;
    const deal = () => {
      const el = story.current;
      if (!el) return;
      const W = innerWidth, H = innerHeight, box = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -box.top / (box.height - H)));
      if (run.current) run.current.style.transform = `translateX(${W * 0.8 - p * (run.current.offsetWidth + W * 0.5)}px)`;
      items.current.forEach((card, i) => {
        if (!card) return;
        const q = 1 - (1 - Math.min(1, Math.max(0, (p + 0.08 - i * 0.27) / 0.25))) ** 3;
        const [dx, dy] = cards[i].from;
        const d = drag.current[i];
        if (!d.held) { d.x += d.vx; d.y += d.vy; d.vx *= 0.95; d.vy *= 0.95; }
        if (p === 0) d.x = d.y = d.vx = d.vy = 0;
        const home = (i - 1.5) * Math.min(W * 0.235, 300), mx = W / 2 - 70, my = H / 2 - 90;
        if (Math.abs(home + d.x) > mx) { d.x = Math.sign(home + d.x) * mx - home; d.vx *= -0.7; }
        if (Math.abs(d.y) > my) { d.y = Math.sign(d.y) * my; d.vy *= -0.7; }
        const x = d.x + (i - 1.5) * Math.min(W * 0.235, 300) + dx * (1 - q) * W;
        const y = d.y + (i % 2 ? 18 : -12) + dy * (1 - q) * H;
        card.style.transform = `translate(${x}px,${y}px) rotate(${(i - 1.5) * 4 + (1 - q) * 40 * (dx || dy)}deg)`;
      });
    };
    const loop = () => { deal(); frame = requestAnimationFrame(loop); };
    loop();
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <section className="story" id="story" ref={story} aria-label="How it works">
      <div className="pin">
        <h2 className="run" ref={run}>Pick a book. Pledge. Read. Chat with Lofi.</h2>
        {cards.map((c, i) => (
          <article className="card" key={c.title} ref={(el) => { items.current[i] = el; }}
            onPointerDown={(e) => { const d = drag.current[i]; Object.assign(d, { held: true, vx: 0, vy: 0, px: e.clientX, py: e.clientY }); e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={(e) => { const d = drag.current[i]; if (!d.held) return; d.vx = e.clientX - d.px; d.vy = e.clientY - d.py; d.x += d.vx; d.y += d.vy; d.px = e.clientX; d.py = e.clientY; }}
            onPointerUp={() => { drag.current[i].held = false; }} onPointerCancel={() => { drag.current[i].held = false; }}>
            <div style={{ backgroundImage: `url(${hero})`, backgroundSize: `auto ${c.size}`, backgroundPosition: c.at }} />
            <h3>{c.title}</h3>
            <p>{c.text}</p>
          </article>
        ))}
        <p className="hint">Scroll to deal the cards, then grab one and throw it.</p>
      </div>
    </section>
  );
}

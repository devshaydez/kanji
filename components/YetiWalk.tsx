"use client";
import { useEffect, useState } from "react";
const FRAMES = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `/assets/yeti-flip-${n}.webp`);
/**
 * Flipbook Lofi for the climb only: eight hand-drawn-style frames of
 * the landing-page yeti, flipped fast like pages of a book so he
 * walks. Idle still frame at rest, and while resting at a checkpoint.
 */
export default function YetiWalk({ walking, label }: { walking: boolean; label: string }) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    FRAMES.forEach((src) => { const img = new Image(); img.src = src; });
  }, []);
  useEffect(() => {
    if (!walking || matchMedia("(prefers-reduced-motion: reduce)").matches) { setFrame(0); return; }
    const id = setInterval(() => setFrame((f) => (f + 1) % FRAMES.length), 105);
    return () => clearInterval(id);
  }, [walking]);
  return <img className="yeti-walk" src={FRAMES[frame]} alt={label} draggable={false} />;
}

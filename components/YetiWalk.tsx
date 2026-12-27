"use client";
import { useEffect, useState } from "react";
const FRAMES = [1, 2, 3, 4].map((n) => `/assets/yeti-walk-${n}.webp`);
/** 3D walk-cycle sprite for the climb only. Idle frame at rest. */
export default function YetiWalk({ walking, label }: { walking: boolean; label: string }) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!walking || matchMedia("(prefers-reduced-motion: reduce)").matches) { setFrame(0); return; }
    const id = setInterval(() => setFrame((f) => (f + 1) % 4), 220);
    return () => clearInterval(id);
  }, [walking]);
  return <img className="yeti-walk" src={FRAMES[frame]} alt={label} draggable={false} />;
}

"use client";
import { useEffect } from "react";
const FRAMES = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `/assets/yeti-flip-${n}.webp`);
const REST = "/assets/yeti-rest.webp";
/** One full two-step cycle (8 frames) per this much trail, so cadence
 * is tied to distance travelled and feet do not slide. */
export const STRIDE_PERCENT = 6;
/**
 * Walk cycle rendered from the rigged enhanced TripoSR yeti model:
 * left foot forward, passing, right foot forward, passing. Frame is
 * driven by trail distance, not a timer. Resting frame stands with
 * feet together.
 */
export default function YetiWalk({ walking, progress = 0, label }: { walking: boolean; progress?: number; label: string }) {
  useEffect(() => {
    [...FRAMES, REST].forEach((src) => { const img = new Image(); img.src = src; });
  }, []);
  const reduced = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frame = Math.floor(Math.abs(progress) / (STRIDE_PERCENT / FRAMES.length)) % FRAMES.length;
  return <img className="yeti-walk" src={walking && !reduced ? FRAMES[frame] : REST} alt={label} draggable={false} />;
}

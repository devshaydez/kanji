"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/** Blur in on enter, blur out on exit, blur-in reveal on scroll. No layout shift: opacity, filter and a small translate only. */
export default function PageMotion({ children }: { children: ReactNode }) {
  const path = usePathname(); const router = useRouter(); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current; if (!root) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    root.classList.remove("pageexit"); root.classList.add("pageenter");
    const t = setTimeout(() => root.classList.remove("pageenter"), 550);
    let io: IntersectionObserver | null = null; let mo: MutationObserver | null = null;
    if (!path.includes("/read") && !path.includes("check-in")) {
      io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io?.unobserve(e.target); } }), { threshold: 0.08, rootMargin: "0px 0px -6% 0px" });
      const scan = () => root.querySelectorAll("section:not(.mount),.stats,.walletaddr,.wallettx li,.pacecard,.talkbook").forEach((el) => {
        if (!el.classList.contains("reveal")) { el.classList.add("reveal"); io?.observe(el); }
      });
      scan(); mo = new MutationObserver(scan); mo.observe(root, { childList: true, subtree: true });
    }
    const click = (ev: MouseEvent) => {
      const a = (ev.target as HTMLElement).closest?.("a[href^='/']") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      const url = new URL(a.href); if (url.pathname === path) return;
      ev.preventDefault(); root.classList.add("pageexit");
      setTimeout(() => router.push(url.pathname + url.search + url.hash), 220);
    };
    root.addEventListener("click", click);
    return () => { clearTimeout(t); io?.disconnect(); mo?.disconnect(); root.removeEventListener("click", click); };
  }, [path, router]);
  return <div ref={ref} className="pagemotion">{children}</div>;
}

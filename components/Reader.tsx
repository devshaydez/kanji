"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, errText, type Goal } from "@/frontend/api";
import { logo, type Book } from "@/frontend/data";
import { dollars, previewText } from "@/frontend/format";
import { useMe } from "@/frontend/session";

/**
 * Reader wired to the API: pages come from the server one at a time and,
 * with a goal, the heartbeat protocol counts reading time server-side
 * (scroll to end, hidden and idle time reported, never a word count).
 * Without a goal it is plain reading with no pledge attached.
 */
export interface ReaderProps {
  book: Book;
  goalId?: string;
  materialId?: string;
  onExit?: () => void;
  onCheck?: (goalId: string, milestoneIndex: number) => void;
}

export default function Reader({ book, goalId, materialId, onExit, onCheck }: ReaderProps) {
  const me = useMe();
  const [goal, setGoal] = useState<Goal | null>(null);
  const [page, setPage] = useState(1); // 1-based, like the API
  const [totalPages, setTotalPages] = useState(0);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [light, setLight] = useState(true);
  const [size, setSize] = useState(20);
  const [zoom, setZoom] = useState(1);
  const [phone, setPhone] = useState(false);
  const [contents, setContents] = useState(false);
  const [note, setNote] = useState("");
  const [paused, setPaused] = useState("");
  const [later, setLater] = useState(false);
  const [wide, setWide] = useState(false);
  const [countedPages, setCountedPages] = useState<number[]>([]);
  const [skimmed, setSkimmed] = useState<number[]>([]);
  const [marks, setMarks] = useState<number[]>([]);
  const [activeSeconds, setActiveSeconds] = useState(0);
  const [threshold, setThreshold] = useState(0);
  const [pageCounted, setPageCounted] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const [tick, setTick] = useState(0);
  const idleSince = useRef(Date.now());
  const scrollEnd = useRef(false);
  // Last server-confirmed active seconds and when they arrived. The counter
  // ticks smoothly from there every second and re-syncs on each heartbeat,
  // instead of jumping in 5 second steps.
  const syncRef = useRef({ active: 0, at: Date.now() });
  const endMarker = useRef<HTMLDivElement>(null);
  const pageRef = useRef(page);
  pageRef.current = page;
  const goalRef = useRef<Goal | null>(null);
  goalRef.current = goal;

  // Goal, settings and resume position.
  useEffect(() => {
    if (!goalId) return;
    api.goal(goalId).then((r) => {
      setGoal(r.goal);
      setCountedPages(r.goal.pagesRead);
      setSkimmed(r.skimmedPages ?? r.goal.skimmedPages);
      setMarks(r.goal.bookmarks);
      setPage(Math.min(Math.max(1, r.goal.currentPage || 1), r.goal.totalPages || 1));
    }).catch((e) => setError(errText(e, "That goal could not be loaded.")));
  }, [goalId]);
  useEffect(() => {
    if (me?.user.settings) {
      setSize(me.user.settings.fontSize || 20);
      setLight(!me.user.settings.darkReader);
    }
  }, [me?.user.settings]);

  const fetchPage = useCallback(async (p: number) => {
    setText(null);
    try {
      const r = materialId ? await api.materialPages(materialId, p, 1) : await api.bookPages(book.slug, p, 1);
      setTotalPages(r.totalPages);
      setText(r.pages[0]?.text ?? "");
    } catch (e) {
      setError(errText(e, "This book could not be loaded. Check your connection and reload."));
    }
  }, [book.slug, materialId]);
  useEffect(() => { void fetchPage(page); }, [page, fetchPage]);

  const beat = useCallback(async (action?: "complete") => {
    const g = goalRef.current;
    if (!g) return null;
    const sentPage = pageRef.current;
    try {
      const r = await api.heartbeat({
        goalId: g.id,
        page: sentPage,
        scrollEnd: scrollEnd.current,
        hidden: document.hidden,
        idleSeconds: Math.round((Date.now() - idleSince.current) / 1000),
        ...(action ? { action } : {}),
      });
      // A slow response for a page already turned past must not reset
      // the counter on the page now open.
      if (pageRef.current !== sentPage) return r;
      syncRef.current = { active: r.activeSeconds, at: Date.now() };
      setActiveSeconds(r.activeSeconds);
      setThreshold(r.threshold);
      setSkimmed(r.skimmedPages);
      if (r.pagesReadList) setCountedPages(r.pagesReadList);
      if (r.counted) setPageCounted(true);
      return r;
    } catch { return null; }
  }, []);

  // Open the page, then heartbeat every 5 seconds while reading.
  useEffect(() => {
    scrollEnd.current = false;
    setAtEnd(false);
    setThreshold(0);
    setActiveSeconds(0);
    syncRef.current = { active: 0, at: Date.now() };
    idleSince.current = Date.now();
    setNote("");
    if (goal) void beat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, goal?.id]);
  useEffect(() => { setPageCounted(countedPages.includes(page)); }, [countedPages, page]);
  useEffect(() => {
    if (!goal) return;
    const t = setInterval(() => { void beat(); }, 5000);
    return () => clearInterval(t);
  }, [goal, beat]);
  // Smooth 1 second counter tick between heartbeats. Pauses when the tab
  // is hidden or the reader has been still past the idle limit, matching
  // what the server counts.
  useEffect(() => {
    if (!goal) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [goal]);
  void tick;
  const idlePaused = Date.now() - idleSince.current > 120000;
  const displaySeconds = pageCounted
    ? Math.max(activeSeconds, threshold)
    : activeSeconds + (typeof document !== "undefined" && !document.hidden && !idlePaused && !paused
        ? Math.min(6, (Date.now() - syncRef.current.at) / 1000)
        : 0);

  // Scroll-to-end marker.
  useEffect(() => {
    const el = endMarker.current;
    if (!el) return;
    if (text === null) return;
    const obs = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !scrollEnd.current) {
        scrollEnd.current = true;
        setAtEnd(true);
        void beat();
      }
    }, { threshold: 0.1 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [text, page, beat]);

  useEffect(() => {
    const fit = () => { setPhone(innerWidth < 700); setZoom(Math.min(1.4, (innerWidth - 48) / 720)); };
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, []);

  const milestone = goal?.milestones.find((m) => m.status === "open" || m.status === "pending-payout");
  const campPages = milestone ? milestone.endPage - milestone.startPage + 1 : 0;
  const campCounted = milestone ? countedPages.filter((p) => p >= milestone.startPage && p <= milestone.endPage).length : 0;
  const ready = Boolean(goal && milestone && milestone.status === "open" && campCounted >= campPages && !later);

  const turn = useCallback(async (to: number) => {
    if (to < 1 || (totalPages && to > totalPages)) return;
    if (goalRef.current && to > pageRef.current) {
      const r = await beat("complete");
      if (r?.result && !r.result.counted) setNote(r.result.reason);
      else setNote("");
    }
    setContents(false);
    scrollTo(0, 0);
    setPage(to);
    if (goalRef.current) api.updateGoal(goalRef.current.id, { currentPage: to }).catch(() => {});
  }, [beat, totalPages]);

  useEffect(() => {
    const active = () => { idleSince.current = Date.now(); };
    const keys = (e: KeyboardEvent) => { active(); if (e.key === "ArrowRight") void turn(pageRef.current + 1); if (e.key === "ArrowLeft") void turn(pageRef.current - 1); };
    const hide = () => {
      if (document.hidden) { void beat(); setPaused("You switched away from this tab."); }
      else { idleSince.current = Date.now(); syncRef.current = { active: syncRef.current.active, at: Date.now() }; void beat(); }
    };
    const idleTimer = setInterval(() => {
      if (goalRef.current && Date.now() - idleSince.current > 120000) setPaused("You have been still for a while.");
    }, 15000);
    const events = ["pointermove", "pointerdown", "wheel", "touchstart", "scroll"];
    events.forEach((e) => addEventListener(e, active, { passive: true }));
    addEventListener("keydown", keys);
    document.addEventListener("visibilitychange", hide);
    return () => {
      events.forEach((e) => removeEventListener(e, active));
      removeEventListener("keydown", keys);
      document.removeEventListener("visibilitychange", hide);
      clearInterval(idleTimer);
    };
  }, [turn, beat]);

  const savePrefs = (nextSize: number, nextLight: boolean) => {
    setSize(nextSize);
    setLight(nextLight);
    if (me) api.updateSettings({ settings: { fontSize: Math.min(26, Math.max(15, nextSize)), darkReader: !nextLight } }).catch(() => {});
  };
  const toggleMark = () => {
    const marked = marks.includes(page);
    setMarks(marked ? marks.filter((m) => m !== page) : [...marks, page]);
    if (goal) api.updateGoal(goal.id, { bookmark: page }).catch(() => {});
  };

  if (error) return <main className="signpage"><p role="alert">{error}</p><p><Link href="/library">Back to the library</Link></p></main>;
  if (text === null && !totalPages) return <main className="signpage"><p>Opening your book…</p></main>;

  const marked = marks.includes(page);
  const shownText = !materialId && page === 1 ? previewText(text ?? "", book.title, book.author, 100000) : text ?? "";
  const paragraphs = shownText.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return (
    <div id="rd" className={`${light ? "light" : ""} ${wide ? "wide" : ""}`}>
      <header>
        {onExit ? <button onClick={onExit}>← Exit</button> : <Link href={materialId ? "/materials" : `/books/${book.slug}`}>← Exit</Link>}
        <b id="rtitle">{book.title}</b>
        <span>
          {goal && milestone && milestone.status === "open" && campCounted >= campPages && (
            onCheck
              ? <button onClick={() => onCheck(goal.id, milestone.index)}>Start check-in</button>
              : <Link href={`/books/${book.slug}/check-in?goal=${goal.id}&milestone=${milestone.index}`}>Start check-in</Link>
          )}
          <button onClick={() => setWide(!wide)}>{wide ? "⤡ Shrink" : "⤢ Expand"}</button>
          <button onClick={() => setContents(!contents)}>Contents</button>
          <button onClick={toggleMark}>{marked ? "★ Saved" : "☆ Bookmark"}</button>
          <button aria-label="Smaller text" onClick={() => savePrefs(Math.max(16, size - 2), light)}>A−</button>
          <button aria-label="Larger text" onClick={() => savePrefs(Math.min(30, size + 2), light)}>A+</button>
          <button onClick={() => savePrefs(size, !light)}>Light / dark</button>
        </span>
      </header>
      {contents && (
        <div id="rtoc">
          {(goal?.milestones ?? []).map((m) => (
            <button key={m.index} onClick={() => void turn(m.startPage)}>
              {m.index === (goal?.milestones.length ?? 1) - 1 ? "Summit" : `Camp ${m.index + 1}`} · pages {m.startPage} to {m.endPage} · {m.status}
            </button>
          ))}
          {marks.map((m) => <button key={`m${m}`} onClick={() => void turn(m)}>★ Page {m}</button>)}
          {!goal && !marks.length && <p>No camps yet. Set a goal and your camps will show here.</p>}
          {skimmed.length > 0 && <p>Pages to revisit: {skimmed.join(", ")}</p>}
        </div>
      )}
      {goal && milestone ? (<>
        <div className="track"><img id="ryeti" src={logo} alt="" style={{ left: `${campPages ? (Math.min(campCounted, campPages) / campPages) * 100 : 0}%` }} /><i>{milestone.index === goal.milestones.length - 1 ? "Summit" : `Camp ${milestone.index + 1}`}</i></div>
        <p id="rsum">{Math.min(campCounted, campPages)} of {campPages} pages to {milestone.index === goal.milestones.length - 1 ? "the summit" : `Camp ${milestone.index + 1}`}</p>
      </>) : <p id="rsum">{goal ? "Every camp is settled. Well climbed." : "Reading without a pledge."}</p>}
      {goal?.judgePreview && <p id="rsum"><b>Judge preview</b> · Fresh demo account · Prepared one-page Camp 1 · Test money is fake</p>}
      <p id="rnote" role="status">{note}</p>
      <div id="paper" className={phone ? "flow" : ""} style={phone ? undefined : { zoom: Math.min(zoom, wide ? 1.4 : 1) * (1 + (size - 20) * 0.05) }}>
        <div id="rhead">{page % 2 ? book.title : book.author}</div>
        <article id="rtext" style={phone ? { fontSize: size - 2 } : undefined}>
          {text === null ? <p>Loading page…</p> : paragraphs.length ? paragraphs.map((p, i) => <p className="p" key={i}>{p}</p>) : <p>This page has no readable text.</p>}
          <div ref={endMarker} aria-hidden="true" />
        </article>
        <div id="rfolio">{page}</div>
      </div>
      <footer>
        <div className="meter"><div id="rbar" style={{ width: `${goal && threshold ? Math.min(1, displaySeconds / threshold) * 100 : pageCounted ? 100 : 0}%`, transition: "width 1s linear" }} /></div>
        <button onClick={() => void turn(page - 1)}>← Back</button>
        <span><b>Page {page} of {totalPages || "…"}</b><small>{!goal ? "No pledge on this book" : pageCounted || countedPages.includes(page) ? "✓ Page counted" : paused || idlePaused ? "Timer paused" : !threshold ? "Reading time counts as you read" : displaySeconds >= threshold && !atEnd ? "Scroll to the end of the page to count it" : `${Math.max(0, Math.ceil(threshold - displaySeconds))}s until this page counts${atEnd ? "" : ", scroll to the end too"}`}</small></span>
        <button className="go" onClick={() => void turn(page + 1)}>Next page <i>→</i></button>
      </footer>
      {(paused || ready) && goal && milestone && (
        <div id="rover"><div>
          {paused ? (<>
            <h3>Timer paused</h3><p>{paused}</p>
            <button className="go" onClick={() => { idleSince.current = Date.now(); syncRef.current = { active: activeSeconds, at: Date.now() }; setPaused(""); void beat(); }}>Resume <i>→</i></button>
          </>) : (<>
            <h3>{milestone.index === goal.milestones.length - 1 ? "The summit check-in is ready" : `Camp ${milestone.index + 1} is ready`}</h3>
            <p>You covered {campPages} pages. {dollars(milestone.shareMicro)} of test money is at stake. Test money is fake.</p>
            {onCheck
              ? <button className="go" onClick={() => onCheck(goal.id, milestone.index)}>Start check-in <i>→</i></button>
              : <Link className="go" href={`/books/${book.slug}/check-in?goal=${goal.id}&milestone=${milestone.index}`}>Start check-in <i>→</i></Link>}
            <button onClick={() => setLater(true)}>Later</button>
          </>)}
        </div></div>
      )}
    </div>
  );
}

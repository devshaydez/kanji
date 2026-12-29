import { uid, type Goal } from "./store";
/** Judge preview: fresh demo account, one prepared page to Camp 1.
 * Normal accounts keep normal milestones and reading rules. The page
 * still counts only after scroll-to-end plus the normal timed threshold
 * for its real word count; only the camp size is prepared short. */
export const JUDGE_BOOK_ID = "yellow-wallpaper";
export const JUDGE_TOTAL_PAGES = 14;
export const JUDGE_PLEDGE_MICRO = 5_000_000;
export function buildJudgeGoal(userId: string, ip: string, now = Date.now()): Goal {
  const durationMs = 30 * 60_000;
  return {
    id: uid(), userId, bookId: JUDGE_BOOK_ID, bookTitle: "The Yellow Wallpaper",
    totalPages: JUDGE_TOTAL_PAGES, pledgeMicro: JUDGE_PLEDGE_MICRO,
    milestones: [
      { index: 0, startPage: 1, endPage: 1, deadline: new Date(now + durationMs / 2).toISOString(), shareMicro: JUDGE_PLEDGE_MICRO / 2, status: "open" },
      { index: 1, startPage: 2, endPage: JUDGE_TOTAL_PAGES, deadline: new Date(now + durationMs).toISOString(), shareMicro: JUDGE_PLEDGE_MICRO / 2, status: "open" },
    ],
    createdAt: new Date(now).toISOString(), goalEnd: new Date(now + durationMs).toISOString(),
    finalDeadline: new Date(now + durationMs + 5 * 60_000).toISOString(), status: "active",
    demo: true, judgePreview: true,
    onChain: { onChain: false, note: "Judge preview, not on-chain yet." },
    returnedMicro: 0, charityMicro: 0, pagesRead: [], skimmedPages: [], bookmarks: [],
    currentPage: 1, createdIp: ip,
  };
}

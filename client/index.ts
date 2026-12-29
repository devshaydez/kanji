/**
 * Kanji client SDK. Types and fetch wrappers for every API endpoint.
 * No UI. Wire any design against this.
 * Usage: const kanji = createKanjiClient({ baseUrl: "" });
 */
export interface ConfigStatus { enokiPublic: boolean; googleClient: boolean; enokiPrivate: boolean; gemini: boolean; database: boolean; charityAddress: boolean; charityIsPlaceholder: boolean; packageId: boolean; configId: boolean; dbusdcType: boolean; pledgeCoinType: boolean; pledgeCoinIsSui: boolean; deepbookPool: boolean; chain: boolean; verifierCap: boolean; verifier: boolean; demoAccount: boolean; seal: boolean; sealCustomServers: boolean; sessionSecret: boolean; cronSecret: boolean; walrusBooks: boolean }
/** Public testnet ids. charityAddress is the real Lofi Foundation address; testnet funds are fake. */
export interface ChainInfo { configured?: boolean; network: string; packageId: string; configId: string; verifierCapId: string; pledgeCoinType: string; dbusdcType: string; suiDbusdcPoolId: string; charityAddress: string; charityIsPlaceholder: boolean }
export interface Health { ok: boolean; network: string; configured: ConfigStatus; chain: ChainInfo; charityIsPlaceholder: boolean; store: string; storeError?: string | null; sessionSecretDevFallback: boolean }
/** One on-chain leg, labelled honestly. onChain is true only when it landed on testnet. */
export interface OnChainLeg { onChain: boolean; pledgeId: string | null; digest: string | null; explorer: string | null; note: string }
export interface Book { id: string; gutenbergId: number; title: string; author: string; category: string; approxWords: number; approxPages: number; approxMinutes: number; blurb: string; wordCountLabel: string }
export interface BookPage { page: number; text: string; words: number }
export interface BooksResponse { books: Book[]; categories: string[]; licenceNote: string }
export interface PagesResponse { book: Book; totalPages: number; source: string; licence: string; pages: BookPage[] }
export interface UserSettings { reminders: boolean; leaderboardOptIn: boolean; longerCheckinTime: boolean; darkReader: boolean; fontSize: number; reminderKinds: { readingDay: boolean; milestoneDue: boolean; deadlineSoon: boolean; moneyReturned: boolean }; readingGenres: string[]; readingDays: string[]; sessionMinutes: number; reminderTime: string; timezone: string; onboardingCompleted: boolean }
export interface User { id: string; name: string; address?: string; demo: boolean; auth: string; createdAt: string; streak: number; badges: string[]; settings: UserSettings }
export type MilestoneStatus = "open" | "pending-payout" | "passed" | "to-charity" | string;
export interface Milestone { index: number; startPage: number; endPage: number; deadline: string; shareMicro: number; status: MilestoneStatus; passedAt?: string; payoutCheckinId?: string; payoutPendingSince?: string; payoutDigest?: string; payoutAttempts?: number; payoutError?: string }
export interface MountainState { companion: "Lofi the Yeti"; campsReached: number; totalCamps: number; heightPercent: number; trailPercent: number; pagesCounted: number; totalPages: number; currentMilestoneIndex: number | null; currentCampPagesCounted: number; currentCampPages: number; stage: "base-camp" | "climbing" | "summit"; label: string; pendingPayoutCamps: number; summitBadge: string; summitReached: boolean; campName: string; lofiLine: string }
export interface PledgeDisclosure { showBeforePledge: true; testMoneyIsFake: true; unfinishedSharesGoTo: "Lofi Foundation"; charityAddress: string; charityIsPlaceholder: boolean; noLofiToken: true; text: string }
export interface Goal { id: string; userId: string; bookId: string; bookTitle: string; totalPages: number; pledgeMicro: number; milestones: Milestone[]; createdAt: string; goalEnd: string; finalDeadline: string; status: string; demo: boolean; judgePreview?: boolean; onChain: { onChain?: boolean; pledgeId?: string; digest?: string; explorer?: string; coinType?: string; amountRaw?: string; cancelDigest?: string; settleDigest?: string; badgeId?: string; badgeDigest?: string; note: string }; returnedMicro: number; charityMicro: number; pagesRead: number[]; skimmedPages: number[]; bookmarks: number[]; currentPage: number; mountain?: MountainState; disclosure?: PledgeDisclosure; pendingPayoutMicro?: number; grace?: GraceState; expeditionId?: string; materialId?: string }
export interface CreateGoalInput { bookId?: string; materialId?: string; expeditionId?: string; pledgeDollars: number; milestoneCount?: number; days?: number; demo?: boolean; demoMinutes?: number; demoGraceMinutes?: number; suiForSwap?: number }
/**
 * Demo goals may already be on testnet (onChain.onChain true, with pledge
 * id and digest). Signed-in goals return txKindBytes to sponsor and sign.
 * When the test pool cannot fill the swap, createGoal throws KanjiApiError
 * with a plain message, no goal is created and no money is taken.
 */
export interface CreateGoalResponse { goal: Goal; disclosure: PledgeDisclosure; tagline: string; txKindBytes: string | null; quote: { quoteOut: number; deepRequired: number } | null; onChain: OnChainLeg & { coinType: string | null; amountRaw: string | null }; configured: ConfigStatus; rules: { cancelWindowHours: number; finalDeadlineDaysAfterGoalEnd: number; demoGraceMinutes: number | null; testMoneyIsFake: boolean } }
/** No word count: the server derives it from the actual book page. */
export interface HeartbeatInput { goalId: string; page: number; scrollEnd?: boolean; hidden?: boolean; idleSeconds?: number; action?: "complete" }
export interface HeartbeatResponse { activeSeconds: number; scrollEnd: boolean; result: { counted: boolean; reason: string; threshold: number }; threshold: number; secondsRemaining: number; counted: boolean; words: number; pagesRead: number; pagesReadList: number[]; skimmedPages: number[]; streak: number }
export interface StartCheckinResponse { checkin: { id: string; mode: "ai" | "practice"; demo: boolean; questions: string[]; totalQuestions: number }; aiConfigured: boolean; companion: "Lofi the Yeti" | null; note: string }
export type AnswerResponse =
  | { hint: string }
  | { nextQuestion: string; answered: number; totalQuestions: number; borderline?: boolean; note?: string }
  | { checkinId: string; passed: boolean; percent: number; reasons: string[]; mode: "ai" | "practice"; demo: boolean; retryAt: string | null; retryNote: string | null; shareMicro: number; legs: Record<string, string> | null; goal: Goal; milestoneStatus: MilestoneStatus; payoutState: "passed" | "pending-payout" | "practice-only" | "passed-local" | null; payoutNote: string | null; retryPayoutPath: string | null; mountain: MountainState; onChain: { onChain: boolean; digest: string | null; explorer: string | null; pledgeId: string | null; transcriptBlobId: string | null }; practiceNote: string | null };
export interface RetryPayoutResponse { checkinId: string; payoutState: "passed" | "pending-payout" | "practice-only" | "passed-local"; milestoneStatus: MilestoneStatus; note: string; shareMicro: number; legs: Record<string, string> | null; goal: Goal; mountain: MountainState; onChain: { onChain: boolean; digest: string | null; explorer: string | null; pledgeId: string | null; transcriptBlobId: string | null } }
export interface ReconcileResponse { goal: Goal; reconcile: { ok: boolean; changed: boolean; chainStatus: "active" | "settled" | "cancelled" | null; note: string; charityMicro?: number; returnedMicro?: number }; note: string }
export interface DashboardGoal extends Goal { mountain: MountainState; progress: { pagesCounted: number; totalPages: number; percent: number }; nextDeadline: string | null; vouches: { id: string; expeditionId: string; milestoneIndex: number; note: string | null; at: string }[]; vouchNote: string; disputes: (Dispute & { copy: string })[] }
export interface DashboardResponse { user: { id: string; name: string; demo: boolean; streak: number; badges: string[] }; companion: { name: "Lofi the Yeti"; line: string }; totals: { lockedMicro: number; returnedMicro: number; charityMicro: number; pendingPayoutMicro: number }; tagline: string; goals: DashboardGoal[] }
export interface WalletValuation { suiQuoteRate: number | null; dbusdcReadyMicro: number; suiValueMicro: number; totalTestDollarsMicro: number }
export interface WalletResponse { wallet: { address: string | null; demo: boolean; balances: { suiMist: string; dbusdcRaw: string } | null; valuation: WalletValuation | null; balanceNote: string | null; totals: { lockedMicro: number; returnedMicro: number; charityMicro: number }; charity: { address: string; isPlaceholder: boolean; name: string }; transactions: { label: string; digest: string; explorer: string; at: string }[]; note: string } }
export interface TalkPace { bookTitle: string; pagesCounted: number; totalPages: number; pagesLeft: number; daysLeft: number; pagesPerDay: number; finishDate: string; milestonesPassed: number; milestonesTotal: number }
export interface TalkReply { reply: string; inScope: boolean; pace: TalkPace | null; suggestedBooks: { id: string; title: string; author: string; category: string; approxPages: number }[] }
export interface HistoryResponse { goals: Goal[]; checkins: { id: string; goalId: string; milestoneIndex: number; mode: string; status: string; scorePercent: number | null; createdAt: string; retryAt: string | null }[]; appeals: Record<string, unknown>[]; pageReads: Record<string, unknown>[] }
export interface ShareCard { readerName: string; bookTitle: string; status: string; demo: boolean; pagesCounted: number; totalPages: number; milestonesPassed: number; milestonesTotal: number; headline: string; tagline: string; mountain: MountainState }
export interface GroupSchedule { pagesPerSession: number; days: string[]; endDate: string; milestoneCount: number }
export interface Club { id: string; name: string; kind: "Yeti expedition"; bookId: string; bookTitle?: string; bookPages?: number | null; materialId?: string | null; material?: Material | null; members?: string[]; memberCount: number; note: string; ownerId?: string | null; isCreator?: boolean; inviteCode?: string; cap?: number; schedule?: GroupSchedule | null; pledgeDollars?: number | null; pledgeNote?: string; invites?: { id: string; code: string; status: string; createdAt: string }[] }
export interface Material { id: string; title: string; format: string; filename: string; sizeBytes: number; sha256: string; totalPages: number; totalWords: number; pageWords: number[]; ocr: boolean; ocrNote: string | null; warnings: string[]; status: "active" | "reported" | "removed"; reportCount: number; ownerId: string; isOwner: boolean; memberCount: number; sharedExpeditionIds: string[]; accessObjectId: string | null; accessDigest: string | null; accessExplorer: string | null; blobId: string; storage: string; createdAt: string }
export interface GroupProgressRow { userId: string; name: string; isCreator: boolean; goalId: string | null; goalStatus: string; pagesCounted: number; totalPages: number; milestonesPassed: number; milestonesTotal: number; mountain: MountainState | null; vouchesReceived: number }
export const RIGHTS_CONFIRMATION_TEXT = "I have the right to share this material with my group in Kanji.";
export interface GraceState { finalDeadline: string; graceEndsAt: string; settleOpensAt: string; inGrace: boolean; disputeWindowOpen: boolean; settleTimeReached: boolean; graceHours: 48; note: string }
export interface Dispute { id: string; userId: string; goalId: string; milestoneIndex: number; checkinId?: string; reason: string; status: "open" | "under-review" | "resolved-upheld" | "resolved-rejected"; createdAt: string; resolvedAt?: string; onChain: { onChain: boolean; digest?: string; explorer?: string; resolveDigest?: string; note: string } }
export interface Vouch { id: string; expeditionId: string; fromUserId: string; toUserId: string; goalId: string; milestoneIndex: number; note?: string; at: string }
export interface JournalNoteMeta { id: string; title: string; blobId: string; createdAt: string; updatedAt: string }
export type VoiceAnswerResponse =
  | { transcript: string; inputMode: "voice"; followUp: boolean; nextQuestion: string; answered: number; totalQuestions: number; note: string }
  | ({ transcript: string; inputMode: "voice" } & Extract<AnswerResponse, { checkinId: string }>);
export class KanjiApiError extends Error { constructor(message: string, public status: number, public data: unknown) { super(message); } }
export interface KanjiClientOptions { baseUrl?: string; fetchImpl?: typeof fetch }
export function createKanjiClient(opts: KanjiClientOptions = {}) {
  const base = (opts.baseUrl ?? "").replace(/\/$/, "");
  const doFetch = opts.fetchImpl ?? fetch;
  async function call<T>(path: string, init?: RequestInit): Promise<T> {
    const r = await doFetch(`${base}${path}`, { credentials: "include", headers: { "content-type": "application/json" }, ...init });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new KanjiApiError((data as { error?: string }).error || `Request failed (${r.status})`, r.status, data);
    return data as T;
  }
  const post = <T>(path: string, bodyObj: unknown) => call<T>(path, { method: "POST", body: JSON.stringify(bodyObj) });
  return {
    health: () => call<Health>("/api/health"),
    root: () => call<Health>("/api/health"),
    books: (q?: string, category?: string) => {
      const p = new URLSearchParams(); if (q) p.set("q", q); if (category) p.set("category", category);
      return call<BooksResponse>(`/api/books?${p}`);
    },
    bookPages: (bookId: string, from = 1, count = 1) => call<PagesResponse>(`/api/books/${bookId}/pages?from=${from}&count=${count}`),
    uploadBookToWalrus: (bookId: string) => post<{ bookId: string; blobId: string; endEpoch: number | null; note: string }>(`/api/books/${bookId}/walrus`, {}),
    demoSignIn: (name?: string) => post<{ user: User; demo: boolean; onChainReady: boolean; store: string; note: string }>("/api/auth/demo", { name }),
    authChallenge: () => post<{ message: string }>("/api/auth/challenge", {}),
    enokiSignIn: (address: string, signature: string) => post<{ user: User }>("/api/auth/enoki", { address, signature }),
    logout: () => post<{ ok: boolean }>("/api/auth/logout", {}),
    me: () => call<{ user: User; goals: Goal[]; store: string }>("/api/me"),
    updateMe: (patch: { name?: string; settings?: Partial<UserSettings> }) => call<{ user: User }>("/api/me", { method: "PATCH", body: JSON.stringify(patch) }),
    deleteMyData: () => call<{ deleted: boolean; note: string }>("/api/me", { method: "DELETE" }),
    dashboard: () => call<DashboardResponse>("/api/dashboard"),
    wallet: () => call<WalletResponse>("/api/wallet"),
    prepareWithdraw: (input: { coin: "sui" | "dbusdc"; amount: string; to: string }) => post<{ txKindBytes: string; coin: "sui" | "dbusdc"; amountRaw: string; amountLabel: string; to: string; note: string }>("/api/wallet/withdraw", input),
    confirmWithdraw: (input: { coin: "sui" | "dbusdc"; amount: string; to: string; digest: string }) => post<{ ok: boolean; digest: string; explorer: string; note: string }>("/api/wallet/withdraw/confirm", input),
    talkHistory: () => call<{ messages: { role: "reader" | "lofi"; text: string; at: string }[]; pace: TalkPace | null; note: string }>("/api/talk"),
    talk: (message: string) => post<TalkReply>("/api/talk", { message }),
    talkVoice: async (audio: Blob): Promise<TalkReply & { transcript: string }> => {
      const form = new FormData();
      form.set("audio", audio);
      const r = await doFetch(`${base}/api/talk/voice`, { method: "POST", credentials: "include", body: form });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new KanjiApiError((data as { error?: string }).error || `Request failed (${r.status})`, r.status, data);
      return data as TalkReply & { transcript: string };
    },
    history: () => call<HistoryResponse>("/api/history"),
    badges: () => call<{ earned: string[]; catalog: { id: string; how: string; earned: boolean }[]; streak: number }>("/api/badges"),
    settings: () => call<{ name: string; settings: UserSettings; demo: boolean }>("/api/settings"),
    telegram: () => call<{ configured: boolean; connected: boolean }>("/api/telegram"),
    connectTelegram: () => call<{ link: string; note: string }>("/api/telegram", { method: "POST" }),
    disconnectTelegram: () => call<{ connected: boolean; note: string }>("/api/telegram", { method: "DELETE" }),
    testTelegram: () => call<{ sent: boolean; note: string }>("/api/telegram/test", { method: "POST" }),
    push: () => call<{ configured: boolean; publicKey: string | null; subscribed: boolean }>("/api/push"),
    savePush: (sub: unknown) => call<{ subscribed: boolean; note: string }>("/api/push", { method: "POST", body: JSON.stringify(sub) }),
    removePush: (endpoint?: string) => call<{ subscribed: boolean; note: string }>("/api/push", { method: "DELETE", body: JSON.stringify({ endpoint }) }),
    testPush: () => call<{ sent: boolean; note: string }>("/api/push/test", { method: "POST" }),
    updateSettings: (patch: { name?: string; settings?: Partial<UserSettings> }) => call<{ name: string; settings: UserSettings }>("/api/settings", { method: "PATCH", body: JSON.stringify(patch) }),
    goals: () => call<{ tagline: string; disclosure: PledgeDisclosure; goals: Goal[] }>("/api/goals"),
    createGoal: (input: CreateGoalInput) => post<CreateGoalResponse>("/api/goals", input),
    goal: (goalId: string) => call<{ goal: Goal; skimmedPages: number[] }>(`/api/goals/${goalId}`),
    updateGoal: (goalId: string, patch: { currentPage?: number; bookmark?: number; pledgeId?: string; digest?: string }) => call<{ goal: Goal }>(`/api/goals/${goalId}`, { method: "PATCH", body: JSON.stringify(patch) }),
    cancelGoal: (goalId: string) => post<{ goal: Goal; note: string; refundMicro: number; txKindBytes: string | null; reconcilePath?: string; onChain: OnChainLeg }>(`/api/goals/${goalId}/cancel`, {}),
    settleGoal: (goalId: string) => post<{ goal: Goal; charityMicro: number; note: string; txKindBytes: string | null; reconcilePath?: string; onChain: OnChainLeg }>(`/api/goals/${goalId}/settle`, {}),
    reconcileGoal: (goalId: string, digest?: string) => post<ReconcileResponse>(`/api/goals/${goalId}/reconcile`, { digest }),
    retryPayout: (checkinId: string) => post<RetryPayoutResponse>(`/api/checkins/${checkinId}/retry-payout`, {}),
    mintBadge: (goalId: string) => post<{ goal: Goal; note: string; txKindBytes: string | null; onChain: OnChainLeg & { badgeId: string | null } }>(`/api/goals/${goalId}/badge`, {}),
    shareCard: (goalId: string) => call<{ card: ShareCard }>(`/api/goals/${goalId}/share`),
    heartbeat: (input: HeartbeatInput) => post<HeartbeatResponse>("/api/sessions/heartbeat", input),
    startCheckin: (goalId: string, milestoneIndex: number) => post<StartCheckinResponse>("/api/checkins", { goalId, milestoneIndex }),
    checkin: (checkinId: string) => call<{ checkin: Record<string, unknown> }>(`/api/checkins/${checkinId}`),
    answerCheckin: (checkinId: string, answer: string) => post<AnswerResponse>(`/api/checkins/${checkinId}/answer`, { answer }),
    checkinHint: (checkinId: string) => post<{ hint: string }>(`/api/checkins/${checkinId}/answer`, { hint: true }),
    appeal: (checkinId: string, note: string) => post<{ appeal: Record<string, unknown>; note: string }>("/api/appeals", { checkinId, note }),
    faucet: (address?: string) => post<Record<string, unknown>>("/api/faucet", { address }),
    sponsorTx: (txKindBytes: string, sender?: string) => post<{ bytes: string; digest: string }>("/api/tx/sponsor", { txKindBytes, sender }),
    executeTx: (digest: string, signature: string) => post<{ digest: string; explorer: string }>("/api/tx/execute", { digest, signature }),
    clubs: () => call<{ kind: "Yeti expedition"; clubs: Club[] }>("/api/clubs"),
    joinClub: (clubId: string) => post<{ club: Club }>(`/api/clubs/${clubId}/join`, {}),
    leaderboard: () => call<{ rows: { name: string; streak: number; badges: number }[]; note: string }>("/api/leaderboard"),
    /** Voice answer: multipart recording. Lofi transcribes and follows up on what was said. Typing stays on answerCheckin. */
    voiceAnswer: async (checkinId: string, audio: Blob): Promise<VoiceAnswerResponse> => {
      const form = new FormData();
      form.set("audio", audio);
      const r = await doFetch(`${base}/api/checkins/${checkinId}/voice`, { method: "POST", credentials: "include", body: form });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new KanjiApiError((data as { error?: string }).error || `Request failed (${r.status})`, r.status, data);
      return data as VoiceAnswerResponse;
    },
    openDispute: (goalId: string, milestoneIndex: number, reason: string, checkinId?: string) =>
      post<{ dispute: Dispute; txKindBytes: string | null; confirmPath: string | null; grace: GraceState; note: string }>("/api/disputes", { goalId, milestoneIndex, reason, checkinId }),
    disputes: () => call<{ disputes: Dispute[] }>("/api/disputes"),
    confirmDispute: (disputeId: string, digest: string) =>
      call<{ dispute: Dispute }>(`/api/disputes/${disputeId}`, { method: "PATCH", body: JSON.stringify({ digest }) }),
    expeditions: () => call<{ kind: "Yeti expedition"; vouchNote: string; expeditions: Club[] }>("/api/expeditions"),
    /** Creator sets material (bookId or materialId), schedule and pledge amount. */
    createExpedition: (input: { bookId?: string; materialId?: string; name?: string; note?: string; pledgeDollars?: number; pagesPerSession?: number; days?: string[]; endDate?: string; milestoneCount?: number }) =>
      post<{ expedition: Club; vouchNote: string }>("/api/expeditions", input),
    expedition: (expeditionId: string) =>
      call<{ expedition: Club; progress: GroupProgressRow[] | null; vouchNote: string }>(`/api/expeditions/${expeditionId}`),
    inviteToExpedition: (expeditionId: string) =>
      post<{ invite: { id: string; code: string; status: string }; expedition: Club; note: string }>(`/api/expeditions/${expeditionId}/invite`, {}),
    declineInvite: (expeditionId: string, inviteCode: string) =>
      call<{ declined: boolean; note: string }>(`/api/expeditions/${expeditionId}/invite`, { method: "PATCH", body: JSON.stringify({ inviteCode }) }),
    removeExpeditionMember: (expeditionId: string, userId: string) =>
      post<{ expedition: Club; progress: GroupProgressRow[]; note: string }>(`/api/expeditions/${expeditionId}/members`, { userId }),
    reportExpedition: (expeditionId: string, reason: string) =>
      post<{ report: Record<string, unknown>; note: string }>(`/api/expeditions/${expeditionId}`, { action: "report", reason }),
    materials: () => call<{ materials: Material[]; rightsText: string; maxUploadBytes: number; ocrMaxPages: number }>("/api/materials"),
    /** Upload own PDF/EPUB/DOCX/text. Rights confirmation is required. */
    uploadMaterial: async (file: Blob & { name?: string }, opts: { title?: string; rightsConfirmation: boolean }): Promise<{ material: Material; note: string }> => {
      const form = new FormData();
      form.set("file", file, file.name || "material");
      if (opts.title) form.set("title", opts.title);
      form.set("rightsConfirmation", String(opts.rightsConfirmation));
      let r: Response;
      try { r = await doFetch(`${base}/api/materials`, { method: "POST", credentials: "include", body: form, signal: AbortSignal.timeout(120000) }); }
      catch { throw new KanjiApiError("That upload took too long and was stopped. Try a smaller file, or the same file again.", 408, {}); }
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new KanjiApiError((data as { error?: string }).error || `Request failed (${r.status})`, r.status, data);
      return data as { material: Material; note: string };
    },
    material: (materialId: string) => call<{ material: Material }>(`/api/materials/${materialId}`),
    materialDownloadUrl: (materialId: string) => `${base}/api/materials/${materialId}/download`,
    materialPages: (materialId: string, from = 1, count = 1) =>
      call<{ material: Material; totalPages: number; pages: BookPage[] }>(`/api/materials/${materialId}/pages?from=${from}&count=${count}`),
    shareMaterial: (materialId: string, expeditionId: string) =>
      post<{ material: Material; expeditionId: string; note: string }>(`/api/materials/${materialId}/share`, { expeditionId }),
    reportMaterial: (materialId: string, reason: string) =>
      post<{ report: Record<string, unknown>; note: string }>(`/api/materials/${materialId}/report`, { reason }),
    removeMaterial: (materialId: string) =>
      call<{ material: Material; note: string }>(`/api/materials/${materialId}`, { method: "DELETE" }),
    joinExpedition: (expeditionId: string, inviteCode?: string) =>
      post<{ expedition: Club; note: string }>(`/api/expeditions/${expeditionId}/join`, { inviteCode }),
    leaveExpedition: (expeditionId: string) =>
      post<{ expedition: Club; note: string }>(`/api/expeditions/${expeditionId}/leave`, {}),
    /** Support signal only: never passes a milestone or moves money. */
    vouch: (expeditionId: string, goalId: string, milestoneIndex: number, note?: string) =>
      post<{ vouch: Vouch; vouchCount: number; milestoneStatus: MilestoneStatus; note: string }>(
        `/api/expeditions/${expeditionId}/vouch`, { goalId, milestoneIndex, note }),
    journal: () => call<{ notes: JournalNoteMeta[]; note: string }>("/api/journal"),
    addJournalNote: (text: string, title?: string) =>
      post<{ note: JournalNoteMeta & { endEpoch: number | null }; storage: string }>("/api/journal", { text, title }),
    journalNote: (noteId: string) => call<{ note: JournalNoteMeta & { text: string } }>(`/api/journal/${noteId}`),
    deleteJournalNote: (noteId: string) =>
      call<{ deleted: boolean; note: string }>(`/api/journal/${noteId}`, { method: "DELETE" }),
    exportJournal: () => call<{ notes: (JournalNoteMeta & { text: string | null })[] }>("/api/journal?export=1"),
  };
}
export type KanjiClient = ReturnType<typeof createKanjiClient>;
/** Micro units to a plain test-money label. 1 test dollar = 1,000,000 micro. */
export const formatTestMoney = (micro: number) => `${(micro / 1_000_000).toFixed(2)} test dollars`;

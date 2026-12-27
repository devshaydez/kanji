import type { Club, State } from "./store";
import { bookById, publicBook } from "./books-data";
import { EXPEDITION_CAP } from "./expeditions";
import { EXPEDITION_KIND, expeditionName, mountainState } from "./lofi";
import { materialView } from "./materials";

/** Group view: terms, material, progress. Never money ranking. */
export function groupView(state: State, c: Club, userId?: string) {
  const material = c.materialId ? state.materials.find((m) => m.id === c.materialId) : undefined;
  const member = Boolean(userId && c.members.includes(userId));
  return {
    id: c.id,
    name: expeditionName(c.name),
    kind: EXPEDITION_KIND,
    bookId: c.bookId,
    bookTitle: material?.title ?? bookById(c.bookId)?.title,
    bookPages: material?.totalPages ?? (bookById(c.bookId) ? publicBook(bookById(c.bookId)!).approxPages : null),
    materialId: c.materialId ?? null,
    material: material && member ? materialView(material, userId) : null,
    note: c.note,
    ownerId: c.ownerId ?? null,
    isCreator: Boolean(userId && c.ownerId === userId),
    memberCount: c.members.length,
    cap: c.cap ?? EXPEDITION_CAP,
    schedule: c.schedule ?? null,
    pledgeDollars: c.pledgeDollars ?? null,
    pledgeNote: "Each member locks their own pledge. One person missing does not affect anyone else's money. Unfinished shares go to the Lofi Foundation.",
    inviteCode: member ? c.inviteCode : undefined,
    invites: member ? (c.invites ?? []).map(({ id, code, status, createdAt }) => ({ id, code, status, createdAt })) : undefined,
    removed: Boolean(c.removed),
    createdAt: c.createdAt ?? null,
  };
}

export function groupProgress(state: State, c: Club) {
  return c.members.map((memberId) => {
    const user = state.users.find((u) => u.id === memberId);
    const goal = state.goals
      .filter((g) => g.userId === memberId && g.expeditionId === c.id && g.status !== "cancelled")
      .pop();
    return {
      userId: memberId,
      name: user?.name ?? "Reader",
      isCreator: c.ownerId === memberId,
      goalId: goal?.id ?? null,
      goalStatus: goal?.status ?? "not-started",
      pagesCounted: goal?.pagesRead.length ?? 0,
      totalPages: goal?.totalPages ?? 0,
      milestonesPassed: goal?.milestones.filter((m) => m.status === "passed").length ?? 0,
      milestonesTotal: goal?.milestones.length ?? 0,
      mountain: goal ? mountainState(goal) : null,
      vouchesReceived: goal ? state.vouches.filter((v) => v.goalId === goal.id).length : 0,
    };
  });
}

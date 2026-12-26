import { describe, expect, it } from "vitest";
import { canReadMaterial, materialBookId, materialView, RIGHTS_TEXT } from "../lib/materials";
import { groupProgress, groupView } from "../lib/groups";
import { vouchError } from "../lib/expeditions";
import type { Club, Goal, Material, State } from "../lib/store";

const material = (over: Partial<Material> = {}): Material => ({
  id: "mat1", ownerId: "owner1", ownerAddress: "0x1", title: "Class notes",
  format: "pdf", filename: "notes.pdf", sizeBytes: 1000, sha256: "ab".repeat(32),
  blobId: "blob1", accessObjectId: "0xacc", totalPages: 2, totalWords: 900,
  pageWords: [450, 450], ocr: false, warnings: [], status: "active",
  reportCount: 0, rightsConfirmedAt: new Date().toISOString(),
  memberUserIds: ["owner1"], sharedExpeditionIds: ["exp1"],
  createdAt: new Date().toISOString(), ...over,
});
const club = (over: Partial<Club> = {}): Club => ({
  id: "exp1", name: "Class climbers", bookId: materialBookId("mat1"), materialId: "mat1",
  members: ["owner1", "mate1"], note: "", ownerId: "owner1", inviteCode: "secret-code",
  cap: 8, schedule: { pagesPerSession: 2, days: ["Mon"], endDate: new Date(Date.now() + 86400_000).toISOString(), milestoneCount: 2 },
  pledgeDollars: 10, invites: [], ...over,
});
const goal = (over: Partial<Goal> = {}): Goal => ({
  id: "g1", userId: "owner1", bookId: materialBookId("mat1"), materialId: "mat1",
  expeditionId: "exp1", bookTitle: "Class notes", totalPages: 2, pledgeMicro: 10_000_000,
  milestones: [{ index: 0, startPage: 1, endPage: 2, deadline: new Date().toISOString(), shareMicro: 10_000_000, status: "open" }],
  createdAt: new Date().toISOString(), goalEnd: new Date().toISOString(),
  finalDeadline: new Date(Date.now() + 86400_000).toISOString(), status: "active",
  demo: true, onChain: { onChain: false, note: "" }, returnedMicro: 0, charityMicro: 0,
  pagesRead: [1], skimmedPages: [], bookmarks: [], currentPage: 1, ...over,
});
const state = (over: Partial<State> = {}): State => ({
  users: [
    { id: "owner1", name: "Owner", demo: true, auth: "demo", createdAt: "", streak: 0, badges: [], settings: { reminders: true, leaderboardOptIn: false, longerCheckinTime: false, darkReader: false, fontSize: 19 } },
    { id: "mate1", name: "Mate", demo: true, auth: "demo", createdAt: "", streak: 0, badges: [], settings: { reminders: true, leaderboardOptIn: false, longerCheckinTime: false, darkReader: false, fontSize: 19 } },
  ],
  goals: [goal()], sessions: [], pageReads: [], checkins: [], appeals: [],
  clubs: [club()], disputes: [], vouches: [], journal: [], materials: [material()],
  reports: [], audit: [], remindersSent: [], outageExtendedFor: [], ...over,
});

describe("uploaded material access", () => {
  it("owner and group members can read; outsiders cannot", () => {
    const s = state();
    expect(canReadMaterial(s, s.materials[0], "owner1")).toBe(true);
    expect(canReadMaterial(s, s.materials[0], "mate1")).toBe(true);
    expect(canReadMaterial(s, s.materials[0], "outsider")).toBe(false);
  });
  it("removed material is unreadable even for the owner; reported stays readable", () => {
    const s = state();
    expect(canReadMaterial(s, material({ status: "removed" }), "owner1")).toBe(false);
    expect(canReadMaterial(s, material({ status: "reported", reportCount: 2 }), "mate1")).toBe(true);
  });
  it("leaving the group closes access", () => {
    const s = state({ clubs: [club({ members: ["owner1"] })] });
    expect(canReadMaterial(s, s.materials[0], "mate1")).toBe(false);
  });
  it("rights text is the exact confirmation", () => {
    expect(RIGHTS_TEXT).toMatch(/right to share/);
  });
  it("view never leaks plaintext or original bytes", () => {
    const v = JSON.stringify(materialView(material(), "owner1"));
    expect(v).not.toMatch(/originalBase64|pages":/);
    expect(v).toMatch(/Seal-encrypted on Walrus/);
  });
});

describe("group terms and progress", () => {
  it("view hides invite code from non-members and states independent pledges", () => {
    const s = state();
    expect(groupView(s, s.clubs[0], "outsider").inviteCode).toBeUndefined();
    expect(groupView(s, s.clubs[0], "mate1").inviteCode).toBe("secret-code");
    expect(groupView(s, s.clubs[0], "mate1").pledgeNote).toMatch(/own pledge/);
    expect(groupView(s, s.clubs[0], "mate1").pledgeNote).toMatch(/Lofi Foundation/);
  });
  it("progress shows pages and camps, no money fields", () => {
    const rows = groupProgress(state(), club());
    expect(rows[0].pagesCounted).toBe(1);
    expect(rows[1].goalStatus).toBe("not-started");
    expect(JSON.stringify(rows)).not.toMatch(/pledgeMicro|returnedMicro|charityMicro/);
  });
  it("vouch works on uploaded-material goals and never moves money", () => {
    const s = state();
    const g = s.goals[0];
    const before = JSON.stringify(g.milestones);
    expect(vouchError(s, { expeditionId: "exp1", fromUserId: "mate1", goal: g, milestoneIndex: 0 })).toBeNull();
    expect(JSON.stringify(g.milestones)).toBe(before);
  });
});

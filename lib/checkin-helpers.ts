import { createHash } from "crypto";
import { bookById } from "./books-data";
import { fetchBookText, uploadToWalrus } from "./books-text";
import { configStatus } from "./config";
import {
  buildRecordPassTx,
  keypairFromEnv,
  sealEncryptTranscript,
  signAndExecute,
} from "./chain";
import type { Checkin, Goal } from "./store";

export async function milestoneExcerpt(goal: Goal, milestoneIndex: number): Promise<string> {
  const m = goal.milestones[milestoneIndex];
  try {
    let pages: string[];
    if (goal.materialId) {
      const { getState } = await import("./store");
      const { materialPages } = await import("./materials");
      const found = await materialPages(await getState(), goal.materialId);
      if (!found) return "";
      pages = found.pages;
    } else {
      const book = bookById(goal.bookId);
      if (!book) return "";
      pages = (await fetchBookText(book)).pages;
    }
    const text = { pages };
    const slice = text.pages.slice(Math.max(0, m.startPage - 1), Math.min(text.pages.length, m.endPage));
    const joined = slice.join("\n");
    return joined.length > 14000 ? joined.slice(0, 7000) + "\n" + joined.slice(-7000) : joined;
  } catch { return ""; }
}

/**
 * On a pass: hash the transcript, Seal-encrypt it, store the ciphertext on
 * Walrus, then record_pass with the hash only. The blob id is kept in the
 * database (checkin.transcriptBlobId), never sent on-chain. Each leg is
 * labelled in the returned map, including onChain true or false, the
 * transaction digest and its explorer link. A practice pass releases
 * nothing for a real goal; in demo mode a practice or AI pass against a
 * real demo pledge records on testnet through the verifier, so the full
 * cycle is proven with demo test money.
 */
export type RecordPassExecutor = (input: {
  checkin: Checkin;
  goal: Goal;
  transcriptHash: string;
}) => Promise<{ digest: string; explorer: string }>;

/** Default executor: verifier signs record_pass on testnet. */
export const executeRecordPass: RecordPassExecutor = async ({ checkin, goal, transcriptHash }) => {
  const kp = keypairFromEnv("VERIFIER_SECRET_KEY");
  if (!kp) throw new Error("verifier not configured");
  const tx = buildRecordPassTx(
    kp.toSuiAddress(),
    goal.onChain.pledgeId!,
    checkin.milestoneIndex,
    transcriptHash,
    goal.onChain.coinType,
  );
  return signAndExecute(tx, kp);
};

export async function recordPassLegs(
  checkin: Checkin,
  goal: Goal,
  executor: RecordPassExecutor = executeRecordPass,
): Promise<Record<string, string>> {
  const transcript = JSON.stringify({
    book: goal.bookTitle,
    milestone: checkin.milestoneIndex,
    qa: checkin.questions.map((q, i) => ({ q: q.q, a: checkin.answers[i] ?? "" })),
    scorePercent: checkin.scorePercent,
    at: new Date().toISOString(),
  });
  const hash = checkin.transcriptHash || createHash("sha256").update(transcript).digest("hex");
  checkin.transcriptHash = hash;
  const legs: Record<string, string> = { ...(checkin.legs ?? {}), transcriptHash: hash, onChain: checkin.recordPassDigest ? "true" : "false" };
  if (checkin.recordPassDigest) {
    legs.recordPass = `recorded on testnet, transaction ${checkin.recordPassDigest}`;
    legs.recordPassDigest = checkin.recordPassDigest;
    return legs;
  }
  const c = configStatus();

  if (checkin.mode === "practice" && !goal.demo) {
    legs.payout = "practice mode: no payout is triggered";
    return legs;
  }
  if (!goal.onChain.pledgeId) {
    legs.recordPass = goal.demo
      ? "demo, not on-chain: no pledge object on testnet, so the pass is recorded here only"
      : "not on-chain: no pledge object recorded, so the pass is recorded here only";
    return legs;
  }

  if (!checkin.transcriptBlobId) try {
    const encrypted = await sealEncryptTranscript(goal.onChain.pledgeId, transcript);
    legs.seal = "transcript encrypted";
    try {
      const up = await uploadToWalrus(encrypted);
      checkin.transcriptBlobId = up.blobId;
      legs.walrus = `encrypted transcript stored, blob ${up.blobId}`;
    } catch (e) {
      legs.walrus = `storage upload failed: ${e instanceof Error ? e.message : "unknown"}`;
    }
  } catch (e) {
    legs.seal = `encryption failed: ${e instanceof Error ? e.message : "unknown"}. Answers are not uploaded anywhere.`;
  }

  if (c.verifier || executor !== executeRecordPass) {
    try {
      const { digest, explorer } = await executor({ checkin, goal, transcriptHash: hash });
      checkin.recordPassDigest = digest;
      legs.onChain = "true";
      legs.recordPass = `recorded on testnet, transaction ${digest}`;
      legs.recordPassDigest = digest;
      legs.recordPassExplorer = explorer;
    } catch (e) {
      legs.recordPass = `pending payout: record_pass did not confirm (${e instanceof Error ? e.message : "unknown"}). The check-in pass is saved and payout can be retried.`;
    }
  } else {
    legs.recordPass =
      "pending payout: verifier not configured, so the share is not released on testnet yet. The check-in pass is saved and payout can be retried.";
  }
  return legs;
}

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
  const book = bookById(goal.bookId);
  if (!book) return "";
  const m = goal.milestones[milestoneIndex];
  try {
    const text = await fetchBookText(book);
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
export async function recordPassLegs(checkin: Checkin, goal: Goal): Promise<Record<string, string>> {
  const transcript = JSON.stringify({
    book: goal.bookTitle,
    milestone: checkin.milestoneIndex,
    qa: checkin.questions.map((q, i) => ({ q: q.q, a: checkin.answers[i] ?? "" })),
    scorePercent: checkin.scorePercent,
    at: new Date().toISOString(),
  });
  const hash = createHash("sha256").update(transcript).digest("hex");
  checkin.transcriptHash = hash;
  const legs: Record<string, string> = { transcriptHash: hash, onChain: "false" };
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

  try {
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

  if (c.verifier) {
    try {
      const kp = keypairFromEnv("VERIFIER_SECRET_KEY")!;
      const tx = buildRecordPassTx(
        kp.toSuiAddress(),
        goal.onChain.pledgeId,
        checkin.milestoneIndex,
        hash,
        goal.onChain.coinType,
      );
      const { digest, explorer } = await signAndExecute(tx, kp);
      checkin.recordPassDigest = digest;
      legs.onChain = "true";
      legs.recordPass = `recorded on testnet, transaction ${digest}`;
      legs.recordPassDigest = digest;
      legs.recordPassExplorer = explorer;
    } catch (e) {
      legs.recordPass = `failed: ${e instanceof Error ? e.message : "unknown"}`;
    }
  } else {
    legs.recordPass =
      "verifier not configured: pass is recorded here only, share is not released on testnet yet";
  }
  return legs;
}

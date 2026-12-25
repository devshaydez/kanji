import { json, err, body, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState, uid, type JournalNote } from "@/lib/store";
import { uploadToWalrus } from "@/lib/books-text";
import { sealEncryptJournal } from "@/lib/chain";
import { decryptNote, journalReaderAddress } from "@/lib/journal";
export const dynamic = "force-dynamic";

/**
 * Private reading journal. Notes are Seal-encrypted under the reader
 * address identity and stored on Walrus; only metadata lives in the
 * database. The server decrypts only for the owner's session (the
 * on-chain policy approves the reader or the verifier; see
 * seal_approve_journal). Plaintext is never stored.
 */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const notes = state.journal.filter((n) => n.userId === user.id);
  const url = new URL(req.url);
  if (url.searchParams.get("export") === "1") {
    const exported = [];
    for (const note of notes) {
      try {
        exported.push({ ...note, text: await decryptNote(note) });
      } catch (e) {
        exported.push({ ...note, text: null, error: e instanceof Error ? e.message : "decrypt failed" });
      }
    }
    return json({ notes: exported, exportedAt: new Date().toISOString() });
  }
  return json({
    notes: notes.map(({ id, title, blobId, createdAt, updatedAt }) => ({
      id,
      title,
      blobId,
      createdAt,
      updatedAt,
      storage: "Seal-encrypted on Walrus",
    })),
    note: "Your journal is private. Notes are encrypted before storage; only your session can read them back.",
  });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("journal", user.id, 60, 3600_000);
  if (limited) return limited;
  const readerAddress = journalReaderAddress(user);
  if (!readerAddress)
    return err("Your account address is not known yet. Sign in again and retry.", 409);
  const b = await body(req);
  const text = String(b.text || "").trim();
  if (!text) return err("Write the note first. Lofi keeps it private.");
  if (text.length > 20000) return err("That note is too long. Keep journal notes under 20,000 characters.");
  const title = String(b.title || "Reading note").trim().slice(0, 120) || "Reading note";
  let blobId: string;
  let endEpoch: number | undefined;
  try {
    const encrypted = await sealEncryptJournal(readerAddress, text);
    const up = await uploadToWalrus(encrypted);
    blobId = up.blobId;
    endEpoch = up.endEpoch;
  } catch (e) {
    return err(
      `The note could not be encrypted and stored: ${e instanceof Error ? e.message : "unknown error"}. Nothing was saved in plain text.`,
      502,
    );
  }
  const note: JournalNote = {
    id: uid(),
    userId: user.id,
    title,
    blobId,
    endEpoch,
    readerAddress,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const state = await getState();
  state.journal.push(note);
  await saveState();
  return json(
    {
      note: { id: note.id, title, blobId, endEpoch: endEpoch ?? null, createdAt: note.createdAt },
      storage: "Seal-encrypted on Walrus",
      noteText: "Saved privately. Lofi does not read your journal.",
    },
    201,
  );
}

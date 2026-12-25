import { json, err } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { decryptNote } from "@/lib/journal";
export const dynamic = "force-dynamic";

/** Read one journal note. Owner session only; anyone else gets 404. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const noteId = (await ctx.params).id;
  const note = state.journal.find((n) => n.id === noteId && n.userId === user.id);
  if (!note) return err("Note not found", 404);
  try {
    const text = await decryptNote(note);
    return json({
      note: { id: note.id, title: note.title, blobId: note.blobId, createdAt: note.createdAt, updatedAt: note.updatedAt, text },
      storage: "Seal-encrypted on Walrus",
    });
  } catch (e) {
    return err(
      `The note could not be decrypted: ${e instanceof Error ? e.message : "unknown error"}`,
      502,
    );
  }
}

/**
 * Delete a journal note. Metadata is removed at once; the encrypted
 * Walrus blob is left to expire unreadable without the reader identity.
 */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const id = (await ctx.params).id;
  const before = state.journal.length;
  state.journal = state.journal.filter((n) => !(n.id === id && n.userId === user.id));
  if (state.journal.length === before) return err("Note not found", 404);
  await saveState();
  return json({
    deleted: true,
    note: "Note deleted. The encrypted copy on Walrus is left to expire and cannot be read without your identity.",
  });
}

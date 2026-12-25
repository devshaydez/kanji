import type { JournalNote, User } from "./store";
import {
  demoAddress,
  keypairFromEnv,
  sealDecryptJournal,
} from "./chain";

export function journalReaderAddress(user: User): string | null {
  return user.address || (user.demo ? demoAddress() : null);
}

export async function decryptNote(note: JournalNote): Promise<string> {
  const { fetchWalrusBlob } = await import("./books-text");
  const encrypted = await fetchWalrusBlob(note.blobId);
  const signer =
    keypairFromEnv("VERIFIER_SECRET_KEY") || keypairFromEnv("DEMO_ACCOUNT_SECRET_KEY");
  if (!signer) throw new Error("Journal decryption is not configured on this deployment.");
  return sealDecryptJournal(encrypted, note.readerAddress, signer);
}

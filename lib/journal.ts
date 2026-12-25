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
  const agg = process.env.WALRUS_AGGREGATOR_URL || "https://aggregator.walrus-testnet.walrus.space";
  const r = await fetch(`${agg}/v1/blobs/${note.blobId}`, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`Stored note could not be fetched (status ${r.status})`);
  const encrypted = new Uint8Array(await r.arrayBuffer());
  const signer =
    keypairFromEnv("VERIFIER_SECRET_KEY") || keypairFromEnv("DEMO_ACCOUNT_SECRET_KEY");
  if (!signer) throw new Error("Journal decryption is not configured on this deployment.");
  return sealDecryptJournal(encrypted, note.readerAddress, signer);
}

import { json, err, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { aiTranscribe, validateVoiceUpload } from "@/lib/ai";
import { talkTurn } from "@/lib/talk-reply";
export const dynamic = "force-dynamic";

/** Ask Lofi by voice: transcribe, then the same scoped talk turn as typing. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("talk-user", user.id, 30, 3600_000);
  if (limited) return limited;
  let audio: Uint8Array;
  let mimeType: string;
  try {
    const form = await req.formData();
    const file = form.get("audio");
    if (!(file instanceof File)) return err("Send the recording in the audio field, or type instead.");
    mimeType = file.type || "audio/webm";
    audio = new Uint8Array(await file.arrayBuffer());
  } catch {
    return err("That recording could not be read. Try again, or type instead.");
  }
  const valid = validateVoiceUpload(mimeType, audio.byteLength);
  if (!valid.ok) return err(valid.error, valid.status);
  try {
    const transcript = await aiTranscribe(audio, valid.mimeType, "Ask Lofi a reading question");
    const out = await talkTurn(user, transcript);
    return json({ transcript, ...out });
  } catch {
    return err("Lofi could not hear that just now. Try again, or type instead.", 502);
  }
}

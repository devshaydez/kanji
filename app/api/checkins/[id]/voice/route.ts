import { json, err, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { configStatus } from "@/lib/config";
import { aiFollowUp, aiTranscribe, validateVoiceUpload } from "@/lib/ai";
import { milestoneExcerpt } from "@/lib/checkin-helpers";
import { finalizeCheckin } from "@/lib/checkin-answer";
import { readingGate } from "@/lib/reading-gate";
export const dynamic = "force-dynamic";

/**
 * Voice check-in: the reader talks with Lofi. One audio answer per
 * request (multipart field `audio`, or JSON {audioBase64, mimeType}).
 * Gemini transcribes it, the transcript joins the same answer list as
 * typed answers, and Lofi's next question is a follow-up built on what
 * the reader just said. Typing stays available on the answer route.
 * Same reading gate, same scoring, same practice rules as text.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const checkinId = (await ctx.params).id;
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("checkin-voice", user.id, 60, 3600_000);
  if (limited) return limited;
  const state = await getState();
  const checkin = state.checkins.find((c) => c.id === checkinId && c.userId === user.id);
  if (!checkin) return err("Check-in not found", 404);
  if (checkin.status !== "open") return err("This check-in is already finished", 409);
  const goal = state.goals.find((g) => g.id === checkin.goalId && g.userId === user.id);
  if (!goal) return err("Goal not found", 404);
  const milestone = goal.milestones[checkin.milestoneIndex];
  if (!milestone) return err("Milestone not found", 404);
  const gate = readingGate(goal, milestone);
  if (!gate.ok)
    return json({ error: gate.message, missingPages: gate.missingPages, skimmedPages: gate.skimmedPages }, 403);
  if (!configStatus().gemini)
    return err(
      "Voice check-in needs the AI service, which is not configured here. Type your answer instead; practice mode still works.",
      503,
    );

  let audio: Uint8Array;
  let mimeType: string;
  const contentType = req.headers.get("content-type") || "";
  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("audio");
      if (!(file instanceof File)) return err("Send the recording in the audio field, or type your answer instead.");
      mimeType = file.type || "audio/webm";
      audio = new Uint8Array(await file.arrayBuffer());
    } else {
      const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      mimeType = String(b.mimeType || "");
      const b64 = String(b.audioBase64 || "");
      if (!b64) return err("Send audioBase64 with mimeType, or type your answer instead.");
      audio = new Uint8Array(Buffer.from(b64, "base64"));
    }
  } catch {
    return err("That recording could not be read. Try again, or type your answer instead.");
  }
  const valid = validateVoiceUpload(mimeType, audio.byteLength);
  if (!valid.ok) return err(valid.error, valid.status);

  const idx = checkin.answers.length;
  const question = checkin.questions[idx];
  if (!question) return err("This check-in has no open question.", 409);
  let transcript: string;
  try {
    transcript = await aiTranscribe(audio, valid.mimeType, question.q);
  } catch {
    return err(
      "Lofi could not hear that clearly. Nothing was scored. Record it again, or type your answer instead.",
      502,
    );
  }
  if (transcript.length < 10)
    return err("That answer was too short to show you read it. Say a little more, or type it instead.");

  checkin.answers.push(transcript.slice(0, 4000));
  (checkin.answerModes ??= []).push("voice");

  if (checkin.answers.length < checkin.questions.length) {
    // Lofi follows up on what the reader just said, leading into the
    // next planned topic. If the follow-up call fails, the planned
    // question stands; the answer is never lost.
    const nextIdx = checkin.answers.length;
    let followUp = false;
    try {
      const excerpt = await milestoneExcerpt(goal, checkin.milestoneIndex);
      const fq = await aiFollowUp({
        bookTitle: goal.bookTitle,
        excerpt,
        question: question.q,
        answer: transcript,
        nextTopic: checkin.questions[nextIdx].q,
      });
      checkin.questions[nextIdx] = { ...fq, followUp: true };
      followUp = true;
    } catch {
      /* planned question stands */
    }
    await saveState();
    return json({
      transcript,
      inputMode: "voice",
      followUp,
      nextQuestion: checkin.questions[nextIdx].q,
      answered: checkin.answers.length,
      totalQuestions: checkin.questions.length,
      note: followUp
        ? "Lofi heard you. The next question builds on what you just said. You can keep talking or type instead."
        : "Lofi heard you. You can keep talking or type instead.",
    });
  }

  try {
    const payload = await finalizeCheckin(checkin, goal, user);
    await saveState();
    return json({ transcript, inputMode: "voice", ...payload });
  } catch (e) {
    await saveState();
    return err(e instanceof Error ? e.message : "Scoring failed just now. That is not a fail.", 502);
  }
}

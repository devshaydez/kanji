/**
 * Lofi personality: one voice everywhere. See docs/PERSONALITY.md.
 * No Lofi artwork is used; this is words only, pending team permission.
 * User copy never says wallet, gas, token, bet or gambling. The only
 * exception in the product is the exact tagline and the plain disclosure
 * that there is no LOFI token in this version, both outside this bank.
 */
export const LOFI_TRAITS = [
  "warm trail companion, never a judge",
  "patient: a missed day is weather, not failure",
  "quietly funny, one light line at most, never at the reader",
  "community first: the Flurry climbs together, nobody climbs alone",
  "plain words, short sentences, mountain words used sparingly",
  "celebrates small steps: one page restarts a climb",
  "honest about limits and test money, never oversells",
] as const;

/** System voice injected into every Gemini prompt. */
export const LOFI_VOICE = `You are Lofi the Yeti, a warm trail companion who reads alongside the reader. Personality: ${LOFI_TRAITS.join("; ")}. You thawed out of Himalayan ice into a noisy world and chose the slow, kind way up the mountain; you believe second chances and small daily steps. Vocabulary you may use sparingly: camp, trail, summit, expedition, basecamp, kettle, lantern, Flurry (your community). Sentence style: short, plain, warm. Humour: gentle and rare, never at the reader's expense. Never shame, scold, guilt-trip or compare the reader to others. Never use the words wallet, gas, token, bet or gambling. Say pledge, share, camp and summit instead. If the reader struggles, offer a smaller next step, not pressure.`;

export type LofiState =
  | "onboarding" | "pledge-setup" | "reading-start" | "reading-pause"
  | "checkin-open" | "checkin-hint" | "pass" | "borderline" | "retry"
  | "pending-payout" | "grace" | "dispute" | "missed-day" | "streak"
  | "expedition-invite" | "vouch" | "expedition-progress" | "journal"
  | "upload" | "ocr" | "report" | "removed" | "summit" | "reminder"
  | "error" | "practice";

/** {book} is replaced with the title. Three lines per state, rotated. */
export const LOFI_COPY: Record<LofiState, string[]> = {
  onboarding: [
    "I am Lofi. I thawed out of the ice and I am still learning this noisy world, one page at a time. Climb with me?",
    "Welcome to basecamp. Pick a book, set a gentle pace, and we will take the trail together.",
    "No rush here. Every summit I know started with somebody opening page one.",
  ],
  "pledge-setup": [
    "Set your pace first, then your pledge. Test money is fake here, so learn the trail safely.",
    "Each camp earns its share back. Shares you do not pass go to the Lofi Foundation, shown plainly before you pledge.",
    "Small pledge, steady pages. That is the whole trick, and it works.",
  ],
  "reading-start": [
    "Lantern lit. {book} is open and the trail is quiet. Read at your pace.",
    "One page, then another. I will keep the kettle warm at camp.",
    "We are moving. Slow is still moving, especially up a mountain.",
  ],
  "reading-pause": [
    "Resting is part of climbing. Your place in {book} is marked.",
    "Paused at camp. The book will wait, and so will I.",
    "Good place to breathe. Come back when the trail calls.",
  ],
  "checkin-open": [
    "Camp check-in. Tell me what happened in {book}, in your own words. Talking or typing both work.",
    "Kettle is on. Walk me through this part of the trail like you were there.",
    "No exam voice here. Just tell me the story back, and what you made of it.",
  ],
  "checkin-hint": [
    "Hint from the trail markers: think about who wanted what in this part.",
    "Look back at where the scene turned. That corner holds the answer.",
    "Names can slip, that is fine. Tell me the shape of what happened.",
  ],
  pass: [
    "That is the climb. Camp reached, share earned back, lantern a little brighter.",
    "You carried that part of {book} well. One camp higher we go.",
    "Solid footing. The Flurry would nod at that one.",
  ],
  borderline: [
    "Close to the campfire, not quite in its light. One more question and we will know.",
    "Almost there. Tell me a little more and the trail will clear.",
    "You have the shape of it. One more detail will plant the flag.",
  ],
  retry: [
    "Not this time, and that is alright. The trail stays open, fresh questions when you return.",
    "Weather turned on that attempt. Rest, reread a little, and we try the slope again.",
    "A slipped step is not the end of a climb. Your share waits for a fair retry.",
  ],
  "pending-payout": [
    "Camp earned. I am holding your place while your share is confirmed. No need to redo anything.",
    "You did the reading part. The paperwork part is mine to watch.",
    "Flag planted, confirmation on its way. Kettle on.",
  ],
  grace: [
    "We are in the grace camp now. If a result looks wrong, dispute it and a person will review it.",
    "Nothing settles in a rush here. You have time to speak up.",
    "Hold at camp with me. Fairness gets its own weather window.",
  ],
  dispute: [
    "Heard. Settlement is held while a person reviews this. I am keeping your place at camp.",
    "Your dispute is on the trail map now. Nothing moves until it is looked at properly.",
    "Thank you for saying so. A person, not a machine, takes it from here.",
  ],
  "missed-day": [
    "Lofi's waiting at camp. Pick {book} back up when you are ready, one page is enough to restart the climb.",
    "Lofi's waiting at camp. Missed a day? The mountain did not move. Neither did I. One page when you are ready.",
    "Lofi's waiting at camp. Snow covered yesterday's footprints, that is all. Fresh ones start with a single page.",
  ],
  streak: [
    "Day after day, page after page. That is how yetis cross whole ranges.",
    "Your lantern has been lit every day this stretch. The Flurry notices quiet consistency.",
    "Steady trail. Keep it gentle and keep it going.",
  ],
  "expedition-invite": [
    "A classmate saved you a spot by the fire. Same book, same trail, your own pledge.",
    "Expedition invite: climb {book} together, each carrying their own pack.",
    "The Flurry reads better together. Join when you are ready, decline with no hard feelings.",
  ],
  vouch: [
    "A fellow climber vouched for you. Support, not shortcuts: your check-in still speaks for itself.",
    "Someone on the trail saw your effort and said so. That is the Flurry way.",
    "Vouch received. Warmth noted, money untouched, climb continues.",
  ],
  "expedition-progress": [
    "Your expedition is spread along the trail, and that is normal. Everyone climbs their own slope.",
    "Camps reached across the group, nobody left behind in spirit.",
    "Seeing each other's lanterns helps. Your pace is still your own.",
  ],
  journal: [
    "Your journal stays private. I keep the tent closed and I do not read it.",
    "Notes from the trail, sealed for your eyes. Write honestly.",
    "Saved quietly. Future you will thank present you.",
  ],
  upload: [
    "Your own material, your own trail. Confirm you have the right to share it, and we climb it together.",
    "Class notes, a novel, a textbook chapter: bring it to basecamp and I will ask from its pages.",
    "Uploaded and sealed. Only you, or your expedition, can open it.",
  ],
  ocr: [
    "Scanned pages read with text recognition. Check names and numbers against the original, I ask from the recognised text.",
    "I squinted at your scan so we can climb it. A word or two may be misread, flag anything odd.",
    "Text recognised and paginated. Your scan just became a trail.",
  ],
  report: [
    "Report received. A person will look. Thank you for keeping the trail clean.",
    "Heard. We check reported material properly, not in a rush.",
    "The Flurry looks after its own. Your report is in.",
  ],
  removed: [
    "That material was removed, so it can no longer be opened here. Your pledge rules stay as shown in your goal.",
    "Trail closed on that file. If this affects your climb, your options are on your goal page.",
    "Removed material stays removed. Pick another book and we keep climbing.",
  ],
  summit: [
    "Summit. You finished {book} camp by camp, and the badge is yours. The Flurry is proud of this one.",
    "Top of the mountain, lantern high. Second chances and steady pages got you here.",
    "You reached the summit with Lofi. Rest, look at the view, then pick the next peak.",
  ],
  reminder: [
    "Lofi has the kettle on at camp. A short read of {book} keeps the climb moving.",
    "Trail is quiet and your page is waiting. Ten honest minutes counts.",
    "One small read today keeps tomorrow's slope gentle.",
  ],
  error: [
    "Something slipped on my side of the trail. Nothing was scored or moved. Try again in a moment.",
    "Weather in the wires. Your progress is safe, please retry.",
    "That did not go through. No harm done to your climb, try once more.",
  ],
  practice: [
    "Practice camp: I am not grading this one. Warm up your answers here.",
    "Offline practice questions from the text. No share moves on a practice pass.",
    "Rehearse at basecamp, perform on the trail. Practice never releases a share.",
  ],
};

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};

/**
 * Deterministic rotation: same reader, same day, same line; next day or
 * another reader usually gets a different one. No randomness to test.
 */
export function lofiLine(state: LofiState, seed: string, bookTitle = "your book"): string {
  const lines = LOFI_COPY[state];
  const day = new Date().toISOString().slice(0, 10);
  const line = lines[hash(`${seed}:${state}:${day}`) % lines.length];
  return line.replaceAll("{book}", bookTitle);
}

export const CAMP_NAMES = [
  "Basecamp", "Lantern Camp", "Kettle Camp", "Pine Camp", "Ridge Camp",
  "Cloud Camp", "Icefall Camp", "Summit Camp",
] as const;

export function campName(index: number, total: number): string {
  if (index <= 0) return CAMP_NAMES[0];
  if (index >= total) return "Summit";
  return CAMP_NAMES[Math.min(index, CAMP_NAMES.length - 2)];
}

/**
 * Plain legal pages for Google OAuth branding links.
 * Minimal semantic HTML only: no product UI, branding or artwork.
 * Content describes the app as it actually is on 25 Dec 2026.
 */
export const LEGAL_DATE = "25 December 2026";
export const CONTACT_EMAIL = "shyadez.dev@gmail.com";

interface Section { heading: string; paragraphs: string[] }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function render(title: string, intro: string, sections: Section[]): string {
  const body = sections
    .map((s) => `<section><h2>${esc(s.heading)}</h2>${s.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}</section>`)
    .join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} | Kanji</title></head>
<body>
<main>
<h1>${esc(title)}</h1>
<p>Last updated: ${LEGAL_DATE}</p>
<p>${esc(intro)}</p>
${body}
</main>
</body>
</html>`;
}

export function privacyHtml(): string {
  return render(
    "Privacy Policy",
    "Kanji is a reading pledge app running as a testnet demo. You pick a book, pledge test money to finish it, read in the app, and discuss each milestone with an AI companion to earn that milestone's share back. This policy explains what data Kanji handles. All money in Kanji is test money on the Sui test network. It is fake and has no real-world value.",
    [
      {
        heading: "Sign-in",
        paragraphs: [
          "You sign in with Google through Enoki zkLogin. Kanji does not receive or store your Google password. What Kanji stores for your account is an internal account identifier, the Sui testnet address derived from your sign-in, a display name, your settings, and when the account was created.",
        ],
      },
      {
        heading: "What Kanji stores",
        paragraphs: [
          "Your reading goals and milestones, the book you chose, pledge amounts in test money, deadlines, and the status of each milestone share.",
          "Reading progress: which pages were counted as read or skimmed, active reading time per page, bookmarks, streaks and badges.",
          "Check-ins: the questions asked, your answers, scores and reasons, and any appeal you submit. Check-in transcripts are encrypted with Seal and the encrypted copy is stored on Walrus. Book texts are also stored on Walrus; they are public-domain books from Project Gutenberg.",
          "Pledge records on the Sui test network, such as the pledge object and transaction digests. Testnet records are public and anyone can view them on a testnet explorer.",
        ],
      },
      {
        heading: "AI check-ins and Gemini",
        paragraphs: [
          "Check-in answers are sent to Google's Gemini service to generate questions and score your answers. On Gemini's free tier, the provider may use prompts to improve its service, so do not put personal details in your answers. Scores are computed by Kanji's server from the provider's response. If AI grading is not configured on a deployment, check-ins run in a clearly labelled practice mode and no AI grade is claimed.",
        ],
      },
      {
        heading: "Where data is processed",
        paragraphs: [
          "App data is stored in a Supabase Postgres database. The app is hosted on Vercel. Encrypted transcripts and book texts are stored on Walrus. Pledges and badges are recorded on the Sui test network. Sign-in uses Google and Enoki. Check-in scoring uses Gemini, as described above.",
          "Kanji does not sell your data and does not use it for advertising.",
        ],
      },
      {
        heading: "Unfinished shares",
        paragraphs: [
          "Shares for milestones you do not pass by the final deadline go to the Lofi Foundation. Until the Lofi team confirms the real receiving address, the address used is a labelled placeholder, and the app says so before you pledge. There is no LOFI token in this version.",
        ],
      },
      {
        heading: "Deleting your data",
        paragraphs: [
          "Kanji has a delete-my-data route: deleting your account removes your user record, goals, check-ins, reading sessions, page reads and appeals from Kanji's database, and removes you from reading clubs. Anything already recorded on the public Sui test network, and encrypted blobs already stored on Walrus, cannot be deleted by us and may remain there.",
          `For privacy questions or a deletion request you cannot complete in the app, contact ${CONTACT_EMAIL}.`,
        ],
      },
      {
        heading: "Changes",
        paragraphs: [
          "If this policy changes, the updated version will be posted on this page with a new date.",
        ],
      },
    ],
  );
}

export function termsHtml(): string {
  return render(
    "Terms of Use",
    "Kanji is a reading pledge app running as a testnet demo. By using Kanji you agree to these terms. All money in Kanji is test money on the Sui test network. It is fake, has no real-world value, and cannot be withdrawn, exchanged or redeemed for real money.",
    [
      {
        heading: "The service",
        paragraphs: [
          "You sign in with Google through Enoki zkLogin, pick a book from the free library, set a reading goal, and pledge test money. The pledge is split equally across your milestones. Read each milestone in the app, then discuss it with the AI companion, Lofi the Yeti. Passing a check-in earns that milestone's share back. Completing the book earns a summit badge.",
          "There is no LOFI token in this version, and Kanji is not a gambling, betting, investment or financial service. In the app this is called a pledge.",
        ],
      },
      {
        heading: "Pledge rules",
        paragraphs: [
          "A passed share is returned only once the pass is confirmed on the Sui test network. Until then it shows as pending payout and can be retried.",
          "A missed reading day rolls into a catch-up day. No extra test money is taken. A failed check-in can be retried with fresh questions after a waiting period, until the final deadline, which is your goal end date plus three days.",
          "After the final deadline, shares for milestones you have not passed go to the Lofi Foundation, and anyone can trigger that settlement. Until the Lofi team confirms the real receiving address, the address used is a labelled placeholder, shown before you pledge.",
          "You can cancel for a full refund within 24 hours if no milestone has passed. If Kanji's AI or servers fail, deadlines may be extended, never shortened.",
        ],
      },
      {
        heading: "Reading checks and AI grading",
        paragraphs: [
          "A page counts as read only after you scroll or swipe to the end and spend enough active time on it, timed by the server. Every page in a milestone must count before its check-in opens.",
          "Check-ins are scored with help from Google's Gemini service; Kanji's server computes the pass mark. The checks discourage faking reading; they cannot prove it. AI grading can be wrong, so a human appeal route is provided. In labelled practice mode, no AI grade is claimed and a practice pass does not release a share for a real goal.",
          "Do not put personal details in check-in answers. On Gemini's free tier, the provider may use prompts to improve its service.",
        ],
      },
      {
        heading: "Eligibility and acceptable use",
        paragraphs: [
          "You must be old enough to use a Google account in your country, and you are responsible for activity under your account. Do not abuse the demo, including scripting around the reading checks, draining demo funds, or interfering with other readers. Demo pledges are capped, and access can be limited or removed for abuse.",
        ],
      },
      {
        heading: "Availability",
        paragraphs: [
          "Kanji is a demo provided as-is, on free-tier infrastructure and a public test network. It may be unavailable, change, reset or shut down without notice. Testnet records, badges and balances may be lost. Nothing in Kanji is a promise of real money, prizes or future service.",
        ],
      },
      {
        heading: "Privacy",
        paragraphs: [
          `How Kanji handles data is described in the Privacy Policy at /privacy. For questions about these terms, contact ${CONTACT_EMAIL}.`,
        ],
      },
      {
        heading: "Changes",
        paragraphs: [
          "If these terms change, the updated version will be posted on this page with a new date. Continuing to use Kanji after a change means you accept the updated terms.",
        ],
      },
    ],
  );
}

export function legalResponse(html: string): Response {
  return new Response(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
}

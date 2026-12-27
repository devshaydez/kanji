/** Date and test-money formatting for the supplied screens. No state. */
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fmt = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
export const fmtWhen = (isoDate: string) => {
  const d = new Date(isoDate);
  return Number.isNaN(+d) ? "Date to confirm" : d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};
/** Micro units to the dollar label the design uses. Test money is fake. */
export const dollars = (micro: number) => `$${(Number.isFinite(micro) ? micro / 1_000_000 : 0).toFixed(2)}`;
export const dueDates = (end: string, from = Date.now()) => [1, 2, 3, 4].map((i) => new Date(from + ((+new Date(`${end}T12:00`) - from) * i) / 4));

export function addToCalendar(title: string, camps: (string | Date)[][]) {
  const day = (d: Date) => iso(d).replaceAll("-", "");
  const events = camps.map(([name, due], i) => `BEGIN:VEVENT\r\nUID:kanji-${i}-${day(due as Date)}@kanji\r\nDTSTAMP:${day(new Date())}T000000Z\r\nDTSTART;VALUE=DATE:${day(due as Date)}\r\nSUMMARY:${name}: ${title}\r\nEND:VEVENT`);
  const url = URL.createObjectURL(new Blob([`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Kanji//EN\r\n${events.join("\r\n")}\r\nEND:VCALENDAR\r\n`], { type: "text/calendar" }));
  Object.assign(document.createElement("a"), { href: url, download: "kanji.ics" }).click();
  URL.revokeObjectURL(url);
}

/** Finite positive number or 0. Display maths must never render NaN. */
export const positive = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
export const countLabel = (value: unknown, singular: string, plural = `${singular}s`): string => {
  const n = Math.round(positive(value));
  return n ? `${n} ${n === 1 ? singular : plural}` : "";
};
/**
 * Book length line from API fields. Pages may come from the real
 * totalPages, minutes from approxMinutes, either may be missing:
 * derive what can be derived, hide the rest, never NaN or blank.
 */
export function bookLengthLabel(pages: unknown, minutes: unknown): string {
  const p = Math.round(positive(pages));
  let m = positive(minutes);
  if (!m && p) m = (p * 450) / 230; // server page size and reading pace
  const hours = m ? Math.max(1, Math.round(m / 60)) : 0;
  const parts = [p ? `About ${p} ${p === 1 ? "page" : "pages"}` : "", hours ? `about ${hours} ${hours === 1 ? "hour" : "hours"} of reading` : ""].filter(Boolean);
  return parts.length ? `${parts.join(", ")}. Lengths are approximate.` : "";
}
export function bookLengthShort(pages: unknown, minutes: unknown): string {
  const p = Math.round(positive(pages));
  let m = positive(minutes);
  if (!m && p) m = (p * 450) / 230;
  const hours = m ? Math.max(1, Math.round(m / 60)) : 0;
  return [p ? `About ${p} ${p === 1 ? "page" : "pages"}` : "", hours ? `${hours} ${hours === 1 ? "hour" : "hours"}` : ""].filter(Boolean).join(" · ");
}
/** Human source label. Raw storage ids stay in the API, never on screen. */
export function sourceLabel(source: unknown): string {
  const s = typeof source === "string" ? source : "";
  if (s.startsWith("walrus:")) return "Stored on Walrus testnet.";
  if (s.startsWith("gutenberg")) return "Source text from Project Gutenberg.";
  if (s === "seal-walrus") return "Stored encrypted on Walrus testnet.";
  return "";
}
/**
 * Preview display only: drop the stored copy's title and licence
 * header so the preview starts at the book itself. The stored copy
 * is unchanged and the licence note still shows under the preview.
 */
export function previewText(text: unknown, title = "", author = "", limit = 320): string {
  let out = (typeof text === "string" ? text : "").replace(/\s+/g, " ").trim();
  out = out.replace(/^\*\*\* START OF (THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*\s*/i, "");
  const header = `${title} by ${author}`.replace(/\s+/g, " ").trim();
  if (header && out.toLowerCase().startsWith(header.toLowerCase())) {
    const rest = out.slice(header.length).trim();
    const licenceEnd = rest.search(/not affiliated with it\.\s*/i);
    if (/^public domain text from project gutenberg/i.test(rest) && licenceEnd >= 0) {
      out = rest.slice(licenceEnd).replace(/^not affiliated with it\.\s*/i, "");
    }
  }
  out = out.replace(/^public domain text from project gutenberg\..*?not affiliated with it\.\s*/i, "");
  return out.slice(0, limit).trim();
}

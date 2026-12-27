/** Date and test-money formatting for the supplied screens. No state. */
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fmt = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
export const fmtWhen = (isoDate: string) => {
  const d = new Date(isoDate);
  return Number.isNaN(+d) ? isoDate : d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};
/** Micro units to the dollar label the design uses. Test money is fake. */
export const dollars = (micro: number) => `$${(micro / 1_000_000).toFixed(2)}`;
export const dueDates = (end: string, from = Date.now()) => [1, 2, 3, 4].map((i) => new Date(from + ((+new Date(`${end}T12:00`) - from) * i) / 4));

export function addToCalendar(title: string, camps: (string | Date)[][]) {
  const day = (d: Date) => iso(d).replaceAll("-", "");
  const events = camps.map(([name, due], i) => `BEGIN:VEVENT\r\nUID:kanji-${i}-${day(due as Date)}@kanji\r\nDTSTAMP:${day(new Date())}T000000Z\r\nDTSTART;VALUE=DATE:${day(due as Date)}\r\nSUMMARY:${name}: ${title}\r\nEND:VEVENT`);
  const url = URL.createObjectURL(new Blob([`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Kanji//EN\r\n${events.join("\r\n")}\r\nEND:VCALENDAR\r\n`], { type: "text/calendar" }));
  Object.assign(document.createElement("a"), { href: url, download: "kanji.ics" }).click();
  URL.revokeObjectURL(url);
}

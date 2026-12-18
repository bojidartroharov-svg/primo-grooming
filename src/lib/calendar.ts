// "Add to calendar" for a booking. The phone's own calendar then reminds the client
// a day before and an hour before — free, and works on every iPhone without any app.

export type CalendarBooking = {
  start: Date;
  minutes: number;
  shop: string;
  service: string;
  barber?: string | undefined;
  address?: string | undefined;
  url?: string | undefined;
  cancelUrl?: string | undefined;
};

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Folds a content line to 75 octets (UTF-8), as RFC 5545 requires — Cyrillic is 2 bytes per letter. */
export function foldLine(line: string) {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "", bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (bytes + n > limit) { out.push(cur); cur = ""; bytes = 0; }
    cur += ch; bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export function buildIcs(b: CalendarBooking, now = new Date()) {
  const end = new Date(b.start.getTime() + b.minutes * 60_000);
  const title = `${b.service} — ${b.shop}`;
  const details = [b.barber ? `При ${b.barber}.` : "", b.cancelUrl ? `Не можеш да дойдеш? Откажи тук: ${b.cancelUrl}` : "", b.url ? `Салонът: ${b.url}` : ""].filter(Boolean).join(" ");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Primo//Booking//BG",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${stamp(b.start)}-${encodeURIComponent(b.shop).slice(0, 40)}@primo`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(b.start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(title)}`,
    ...(b.address ? [`LOCATION:${esc(b.address)}`] : []),
    ...(details ? [`DESCRIPTION:${esc(details)}`] : []),
    ...(b.url ? [`URL:${b.url}`] : []),
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P1D", `DESCRIPTION:${esc(`Утре: ${title}`)}`, "END:VALARM",
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT1H", `DESCRIPTION:${esc(`След 1 час: ${title}`)}`, "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** Google Calendar link (Android users usually have it as their calendar). */
export function googleCalendarUrl(b: CalendarBooking) {
  const end = new Date(b.start.getTime() + b.minutes * 60_000);
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: `${b.service} — ${b.shop}`,
    dates: `${stamp(b.start)}/${stamp(end)}`,
    ...(b.address ? { location: b.address } : {}),
    details: [b.barber ? `При ${b.barber}.` : "", b.url ?? ""].filter(Boolean).join(" "),
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** Link to the .ics file for a booking (served by /api/public/calendar). */
export function calendarFileUrl(q: { shop: string; service: string; start: string; staff?: string | undefined; b?: string | undefined }) {
  const p = new URLSearchParams({ shop: q.shop, service: q.service, start: q.start, ...(q.staff ? { staff: q.staff } : {}), ...(q.b ? { b: q.b } : {}) });
  return `/api/public/calendar?${p.toString()}`;
}

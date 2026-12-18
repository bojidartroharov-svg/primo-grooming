import { sofiaParts, sofiaTime } from "./time";

/** Text of the push an owner gets for a new online booking. */
export function newBookingMessage(b: { client_name: string; start_time: string; services: { name: string } | null; staff: { name: string } | null }) {
  const date = sofiaParts(b.start_time).date.split("-").reverse().slice(0, 2).join(".");
  const what = [b.services?.name, b.staff?.name && `при ${b.staff.name}`].filter(Boolean).join(" ");
  return { title: "Нова резервация", body: `${b.client_name.trim().slice(0, 40)} · ${date} в ${sofiaTime(b.start_time)}${what ? ` · ${what}` : ""}` };
}

/** Ids that are in `now` but were not in `before` (new bookings since the last refresh). */
export function newIds<T extends { id: string | number }>(before: T[] | undefined, now: T[] | undefined) {
  if (!before || !now) return [];
  const seen = new Set(before.map((a) => String(a.id)));
  return now.filter((a) => !seen.has(String(a.id)));
}

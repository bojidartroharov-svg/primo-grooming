// Pure helpers for booking push messages (confirmation + 24h/1h reminders).
export type ReminderKind = "24h" | "1h";
const HOUR = 3600_000;

export function formatSofia(iso: string) {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("bg-BG", { timeZone: "Europe/Sofia", day: "2-digit", month: "2-digit" }).format(d);
  const time = new Intl.DateTimeFormat("bg-BG", { timeZone: "Europe/Sofia", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return { date, time };
}

/** At save time, reminders whose moment already passed are marked done so they never fire late. */
export function initialReminderFlags(startIso: string, now = Date.now()) {
  const left = new Date(startIso).getTime() - now;
  const stamp = new Date(now).toISOString();
  return {
    reminder_24h_sent_at: left <= 24 * HOUR ? stamp : null,
    reminder_1h_sent_at: left <= HOUR ? stamp : null,
  };
}

export function dueReminder(
  sub: { start_time: string | null; reminder_24h_sent_at: string | null; reminder_1h_sent_at: string | null },
  now = Date.now(),
): ReminderKind | null {
  if (!sub.start_time) return null;
  const left = new Date(sub.start_time).getTime() - now;
  if (left <= 0) return null;
  if (!sub.reminder_1h_sent_at && left <= HOUR) return "1h";
  if (!sub.reminder_24h_sent_at && left <= 24 * HOUR && left > HOUR) return "24h";
  return null;
}

export function messageFor(kind: ReminderKind | "confirm", shop: string, startIso: string) {
  const { date, time } = formatSofia(startIso);
  if (kind === "confirm") return `Резервацията е потвърдена: ${shop}, ${date} в ${time} ч.`;
  if (kind === "24h") return `Напомняне: утре (${date}) имате час в ${shop} от ${time} ч.`;
  return `Напомняне: часът ви в ${shop} започва в ${time} ч. (след около 1 час).`;
}

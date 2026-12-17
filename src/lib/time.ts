// All shops are in Bulgaria, so every booking time is Sofia wall-clock time,
// whatever the time zone of the visitor's phone or of the server.
export const SHOP_TZ = "Europe/Sofia";

const fmt = new Intl.DateTimeFormat("en-US", {
  timeZone: SHOP_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Sofia calendar date ("YYYY-MM-DD") and minutes since midnight for an instant. */
export function sofiaParts(at: Date | string | number = new Date()) {
  const parts = Object.fromEntries(fmt.formatToParts(new Date(at)).map((p) => [p.type, p.value]));
  const date = `${parts["year"]}-${parts["month"]}-${parts["day"]}`;
  const minutes = Number(parts["hour"]) * 60 + Number(parts["minute"]);
  return { date, minutes, weekday: weekdayOf(date) };
}

/** 0 = Sunday … 6 = Saturday for a "YYYY-MM-DD" date, independent of any time zone. */
export function weekdayOf(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
}

/** Minutes Sofia is ahead of UTC at a given instant (120 in winter, 180 in summer). */
function offsetAt(ms: number) {
  const { date, minutes } = sofiaParts(ms);
  const [y, m, d] = date.split("-").map(Number);
  const wall = Date.UTC(y!, m! - 1, d!, Math.floor(minutes / 60), minutes % 60);
  return Math.round((wall - Math.floor(ms / 60000) * 60000) / 60000);
}

/** Sofia wall-clock date + "HH:MM" → UTC ISO string. */
export function sofiaToUtc(date: string, time: string) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y!, m! - 1, d!, hh ?? 0, mm ?? 0);
  let ms = guess - offsetAt(guess) * 60000;
  const second = guess - offsetAt(ms) * 60000; // corrects guesses that straddle a DST switch
  if (second !== ms) ms = second;
  return new Date(ms).toISOString();
}

/** Today's date in Sofia ("YYYY-MM-DD"). */
export const todaySofia = (now: Date = new Date()) => sofiaParts(now).date;

/** UTC bounds of a whole Sofia calendar day. */
export function sofiaDayRange(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y!, m! - 1, d! + 1)).toISOString().slice(0, 10);
  return { start: sofiaToUtc(date, "00:00"), end: sofiaToUtc(next, "00:00") };
}

/** "HH:MM" in Sofia for an instant. */
export function sofiaTime(at: Date | string | number) {
  const { minutes } = sofiaParts(at);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

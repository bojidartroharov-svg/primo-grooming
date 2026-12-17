import { sofiaParts, weekdayOf } from "./time";

export const toMin = (t: string) => {
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
export const toHHMM = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** working_days uses 1=Mon … 6=Sat, 0 or 7 = Sun. */
export function isWorkingDay(date: string, workingDays: number[]) {
  const d = weekdayOf(date);
  return workingDays.some((w) => w % 7 === d);
}

export type Busy = { start: number; end: number };

export function buildSlots(opts: {
  open: string;
  close: string;
  interval: number;
  duration: number;
  busy: Busy[];
  minStart?: number;
}) {
  const { open, close, interval, duration, busy, minStart = -1 } = opts;
  const out: { time: string; available: boolean }[] = [];
  const step = Math.max(5, interval || 30);
  for (let s = toMin(open); s + duration <= toMin(close); s += step) {
    const clash = busy.some((b) => s < b.end && s + duration > b.start);
    out.push({ time: toHHMM(s), available: !clash && s > minStart });
  }
  return out;
}

export type DaySchedule = { active: boolean; open_time: string; close_time: string; slots?: string[] };
export type WeekSchedule = Record<string, DaySchedule>;

/** Keys "0".."6" match JS getDay(): 0 = Sunday, 1 = Monday … 6 = Saturday. */
export const DEFAULT_WEEK: WeekSchedule = {
  "1": { active: true, open_time: "09:00", close_time: "19:00" },
  "2": { active: true, open_time: "09:00", close_time: "19:00" },
  "3": { active: true, open_time: "09:00", close_time: "19:00" },
  "4": { active: true, open_time: "09:00", close_time: "19:00" },
  "5": { active: true, open_time: "09:00", close_time: "19:00" },
  "6": { active: true, open_time: "10:00", close_time: "16:00" },
  "0": { active: false, open_time: "10:00", close_time: "16:00" },
};

export function dayScheduleFor(date: string, week: WeekSchedule | null | undefined): DaySchedule {
  const d = String(weekdayOf(date));
  return week?.[d] ?? DEFAULT_WEEK[d]!;
}

/** Exact start times chosen by the shop (e.g. ["09:00","10:30"]), sorted, with clashes marked unavailable. */
export function buildFixedSlots(opts: { times: string[]; duration: number; busy: Busy[]; minStart?: number }) {
  const { times, duration, busy, minStart = -1 } = opts;
  return [...new Set(times)].sort().map((time) => {
    const s = toMin(time);
    const clash = busy.some((b) => s < b.end && s + duration > b.start);
    return { time, available: !clash && s > minStart };
  });
}

/** All half-hour marks between 06:00 and 22:30 — the grid owners pick from. */
export const HALF_HOURS = Array.from({ length: 34 }, (_, i) => toHHMM(360 + i * 30));

/** Is the shop open at `now` (Sofia time) according to its weekly schedule? */
export function isOpenNow(week: WeekSchedule | null | undefined, now = new Date()) {
  const { weekday, minutes: m } = sofiaParts(now);
  const d = week?.[String(weekday)] ?? DEFAULT_WEEK[String(weekday)]!;
  if (!d.active) return false;
  const toM = (t: string) => { const [h, mm] = t.split(":").map(Number); return h! * 60 + (mm ?? 0); };
  const open = d.slots?.length ? toM([...d.slots].sort()[0]!) : toM(d.open_time);
  const close = d.slots?.length ? toM([...d.slots].sort().at(-1)!) + 30 : toM(d.close_time);
  return m >= open && m < close;
}

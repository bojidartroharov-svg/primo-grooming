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

/* ---------- "Any barber" ---------- */
export type SlotOption = { time: string; available: boolean; staffIds: string[] };

/** Slots for one barber's day (fixed start times or an open–close range). */
export function daySlots(day: DaySchedule, duration: number, busy: Busy[], minStart = -1) {
  if (!day.active) return [];
  return day.slots?.length
    ? buildFixedSlots({ times: day.slots, duration, busy, minStart })
    : buildSlots({ open: day.open_time, close: day.close_time, interval: 30, duration, busy, minStart });
}

/** Merges every barber's slots: a time is free if at least one barber is free then. Least-busy barber first. */
export function buildAnySlots(
  barbers: { id: string; day: DaySchedule; busy: Busy[] }[],
  duration: number,
  minStart = -1,
): SlotOption[] {
  const byTime = new Map<string, { id: string; load: number }[]>();
  for (const b of barbers) {
    for (const s of daySlots(b.day, duration, b.busy, minStart)) {
      const list = byTime.get(s.time) ?? [];
      if (s.available) list.push({ id: b.id, load: b.busy.length });
      byTime.set(s.time, list);
    }
  }
  return [...byTime.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([time, free]) => ({ time, available: free.length > 0, staffIds: free.sort((x, y) => x.load - y.load).map((f) => f.id) }));
}

/* ---------- Opening status ---------- */
const DAY_NAMES = ["неделя", "понеделник", "вторник", "сряда", "четвъртък", "петък", "събота"];
export const DAY_SHORT = ["Нд", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

/** [open, close] in minutes for a weekday, or null when closed. */
export function dayBounds(week: WeekSchedule | null | undefined, weekday: number): [number, number] | null {
  const d = week?.[String(weekday)] ?? DEFAULT_WEEK[String(weekday)]!;
  if (!d.active) return null;
  if (d.slots?.length) {
    const s = [...d.slots].sort();
    return [toMin(s[0]!), toMin(s.at(-1)!) + 30];
  }
  return [toMin(d.open_time), toMin(d.close_time)];
}

/** "Отворено до 19:00" / "Затворено · отваря утре в 09:00" — in Sofia time. */
export function openStatus(week: WeekSchedule | null | undefined, now = new Date()) {
  const { weekday, minutes } = sofiaParts(now);
  const today = dayBounds(week, weekday);
  if (today && minutes >= today[0] && minutes < today[1]) return { open: true, text: `Отворено до ${toHHMM(today[1])}` };
  if (today && minutes < today[0]) return { open: false, text: `Затворено · отваря в ${toHHMM(today[0])}` };
  for (let i = 1; i <= 7; i++) {
    const wd = (weekday + i) % 7;
    const b = dayBounds(week, wd);
    if (b) return { open: false, text: `Затворено · отваря ${i === 1 ? "утре" : `в ${DAY_NAMES[wd]}`} в ${toHHMM(b[0])}` };
  }
  return { open: false, text: "Затворено" };
}

/** Next `count` days starting today (Sofia), for the date picker strip. */
export function nextDays(today: string, count = 14) {
  const [y, m, d] = today.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(Date.UTC(y!, m! - 1, d! + i)).toISOString().slice(0, 10);
    const weekday = weekdayOf(date);
    return { date, weekday, label: i === 0 ? "Днес" : i === 1 ? "Утре" : DAY_SHORT[weekday]!, day: Number(date.slice(8)) };
  });
}

export const toMin = (t: string) => {
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
export const toHHMM = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** working_days uses 1=Mon … 6=Sat, 0 or 7 = Sun. */
export function isWorkingDay(date: string, workingDays: number[]) {
  const d = new Date(`${date}T12:00:00`).getDay();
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

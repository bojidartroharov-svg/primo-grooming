import { buildAnySlots, daySlots, toHHMM, toMin, type Busy, type DaySchedule } from "@/lib/slots";

/** How two people get served: at the same time by two specialists, or one after the other by one. */
export type PairPlan =
  { kind: "together"; staff: [string, string] } | { kind: "back"; staff: string };
export type PairSlot = { time: string; available: boolean; plans: PairPlan[] };

type Barber = { id: string; day: DaySchedule; busy: Busy[] };

/**
 * Times a booking for two can start. Same time with two different specialists comes first
 * (nobody waits); otherwise one specialist serves both back to back (needs twice the time).
 * `onlyStaff` limits it to one chosen specialist (back to back only).
 */
export function buildPairSlots(
  barbers: Barber[],
  duration: number,
  minStart = -1,
  onlyStaff?: string,
): PairSlot[] {
  const plans = new Map<string, PairPlan[]>();
  const add = (time: string, p: PairPlan) => plans.set(time, [...(plans.get(time) ?? []), p]);
  const pool = onlyStaff ? barbers.filter((b) => b.id === onlyStaff) : barbers;
  if (!onlyStaff) {
    for (const s of buildAnySlots(pool, duration, minStart)) {
      const ids = s.staffIds;
      for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++)
          add(s.time, { kind: "together", staff: [ids[i]!, ids[j]!] });
    }
  }
  for (const b of pool) {
    for (const s of daySlots(b.day, duration * 2, b.busy, minStart))
      if (s.available) add(s.time, { kind: "back", staff: b.id });
  }
  // Every time either person could start appears, so the grid stays the same shape as for one person.
  const times = new Set<string>();
  for (const b of pool)
    for (const s of daySlots(b.day, duration, b.busy, minStart)) times.add(s.time);
  for (const t of plans.keys()) times.add(t);
  return [...times]
    .sort()
    .map((time) => ({
      time,
      available: (plans.get(time)?.length ?? 0) > 0,
      plans: plans.get(time) ?? [],
    }));
}

/** Start time of the second person's visit. */
export const secondStart = (time: string, plan: PairPlan, duration: number) =>
  plan.kind === "together" ? time : toHHMM(toMin(time) + duration);

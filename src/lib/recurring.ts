import { supabase } from "@/lib/supabase";
import { weekdayOf } from "@/lib/time";

/** 0 = one-off, 1 = every week, 2 = every other week. */
export type Repeat = 0 | 1 | 2;

export const REPEAT_LABEL: Record<Repeat, string> = {
  0: "Еднократно",
  1: "Всяка седмица",
  2: "През седмица",
};
const WEEKDAY_ON = [
  "всяка неделя",
  "всеки понеделник",
  "всеки вторник",
  "всяка сряда",
  "всеки четвъртък",
  "всеки петък",
  "всяка събота",
];
const WEEKDAY_ON_ALT = [
  "през неделя",
  "през понеделник",
  "през вторник",
  "през сряда",
  "през четвъртък",
  "през петък",
  "през събота",
];

/** "всяка събота в 11:00" / "през събота в 11:00" (every other Saturday). */
export function describeRepeat(date: string, time: string, repeat: Repeat): string {
  if (!repeat) return "";
  const wd = weekdayOf(date);
  return `${(repeat === 1 ? WEEKDAY_ON : WEEKDAY_ON_ALT)[wd]} в ${time}`;
}

/** The next `count` dates of a series starting on `date` (YYYY-MM-DD), `repeat` weeks apart. */
export function nextDates(date: string, repeat: Repeat, count: number): string[] {
  if (!repeat) return [date];
  const [y, m, d] = date.split("-").map(Number);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = new Date(Date.UTC(y!, m! - 1, d! + i * 7 * repeat));
    out.push(t.toISOString().slice(0, 10));
  }
  return out;
}

export const shortDate = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}`;

type SeriesResult = { created: number; skipped: string[] };

/** Owner or specialist books the same slot every week / every other week. */
export async function createSeries(p: {
  tenantId: string;
  staffId: string | number;
  serviceId: string | number;
  name: string;
  phone: string | null;
  date: string;
  time: string;
  repeat: 1 | 2;
}): Promise<SeriesResult> {
  const { data, error } = await supabase
    .from("recurring_series")
    .insert({
      tenant_id: p.tenantId,
      staff_id: p.staffId,
      service_id: p.serviceId,
      client_name: p.name,
      client_phone: p.phone,
      weekday: weekdayOf(p.date),
      start_at: p.time,
      interval_weeks: p.repeat,
      first_date: p.date,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "42P01" || /recurring_series/.test(error.message))
      throw new Error("Повтарящите се часове още не са включени. Изпълнете SQL файла от 22.12.");
    if (error.code === "42501")
      throw new Error("Само собственикът или специалистът може да записва повтарящи се часове.");
    throw new Error(error.message);
  }
  return extendSeries(p.tenantId, (data as { id: string }).id);
}

export async function extendSeries(
  tenantId: string,
  seriesId: string | null = null,
): Promise<SeriesResult> {
  const { data, error } = await supabase.rpc("extend_recurring_series", {
    p_tenant: tenantId,
    p_series: seriesId,
    p_weeks: 12,
  });
  if (error) throw new Error(error.message);
  const r = (data ?? {}) as { created?: number; skipped?: string[] };
  return { created: r.created ?? 0, skipped: r.skipped ?? [] };
}

/** Keeps every active series filled 12 weeks ahead; silently does nothing before the SQL is run. */
export async function topUpSeries(tenantId: string): Promise<number> {
  try {
    return (await extendSeries(tenantId)).created;
  } catch {
    return 0;
  }
}

export async function stopSeries(seriesId: string): Promise<number> {
  const { data, error } = await supabase.rpc("stop_recurring_series", { p_series: seriesId });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

export type SeriesInfo = { id: string; interval_weeks: number; active: boolean };

export async function fetchSeries(tenantId: string): Promise<Map<string, SeriesInfo>> {
  const { data, error } = await supabase
    .from("recurring_series")
    .select("id,interval_weeks,active")
    .eq("tenant_id", tenantId);
  if (error) return new Map();
  return new Map((data as SeriesInfo[]).map((s) => [s.id, s]));
}

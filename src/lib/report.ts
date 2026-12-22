import { supabase } from "@/lib/supabase";
import { sofiaParts, sofiaToUtc } from "@/lib/time";
import { phoneKey } from "@/lib/clients";

export type ReportRow = {
  start_time: string;
  status: string;
  client_phone: string | null;
  services: { name: string; price_bgn: number } | null;
  staff: { name: string } | null;
};

export type MonthReport = {
  revenue: number; // completed visits
  expected: number; // still-confirmed visits later this month
  visits: number; // completed
  booked: number; // all non-cancelled bookings
  noShows: number;
  canceled: number;
  noShowRate: number; // % of past bookings that were no-shows
  clients: number; // unique phones with a completed visit
  newClients: number; // of those, first time at this salon
  avgTicket: number;
  topServices: { name: string; count: number; revenue: number }[];
  byStaff: { name: string; visits: number; revenue: number }[];
  byWeekday: number[]; // 0 = Sunday, bookings per weekday
  busiestHour: number | null;
};

const WD = ["Неделя", "Понеделник", "Вторник", "Сряда", "Четвъртък", "Петък", "Събота"];
export const weekdayName = (i: number) => WD[i] ?? "";

export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y! + 1}-01` : `${y}-${String(m! + 1).padStart(2, "0")}`;
  return { start: sofiaToUtc(`${month}-01`, "00:00"), end: sofiaToUtc(`${next}-01`, "00:00") };
}

const isCanceled = (s: string) => s === "canceled" || s === "cancelled";

/** Pure: everything the report shows, from the month's bookings and the phones seen before the month. */
export function buildReport(
  rows: ReportRow[],
  earlierPhones: Set<string>,
  now = Date.now(),
): MonthReport {
  let revenue = 0,
    expected = 0,
    visits = 0,
    booked = 0,
    noShows = 0,
    canceled = 0,
    past = 0;
  const clients = new Set<string>();
  const services = new Map<string, { count: number; revenue: number }>();
  const staff = new Map<string, { visits: number; revenue: number }>();
  const byWeekday = [0, 0, 0, 0, 0, 0, 0];
  const byHour = new Map<number, number>();
  for (const r of rows) {
    const price = Number(r.services?.price_bgn ?? 0);
    if (isCanceled(r.status)) {
      canceled++;
      continue;
    }
    booked++;
    const { weekday, minutes } = sofiaParts(r.start_time);
    byWeekday[weekday] = (byWeekday[weekday] ?? 0) + 1;
    const h = Math.floor(minutes / 60);
    byHour.set(h, (byHour.get(h) ?? 0) + 1);
    if (Date.parse(r.start_time) < now) past++;
    if (r.status === "no_show") {
      noShows++;
      continue;
    }
    if (r.status === "completed") {
      visits++;
      revenue += price;
      const k = phoneKey(r.client_phone);
      if (k.length >= 8) clients.add(k);
      const sv = services.get(r.services?.name ?? "—") ?? { count: 0, revenue: 0 };
      services.set(r.services?.name ?? "—", { count: sv.count + 1, revenue: sv.revenue + price });
      const st = staff.get(r.staff?.name ?? "—") ?? { visits: 0, revenue: 0 };
      staff.set(r.staff?.name ?? "—", { visits: st.visits + 1, revenue: st.revenue + price });
    } else if (r.status === "confirmed" && Date.parse(r.start_time) >= now) expected += price;
  }
  let busiestHour: number | null = null;
  for (const [h, n] of byHour)
    if (busiestHour === null || n > (byHour.get(busiestHour) ?? 0)) busiestHour = h;
  return {
    revenue,
    expected,
    visits,
    booked,
    noShows,
    canceled,
    noShowRate: past ? Math.round((noShows / past) * 100) : 0,
    clients: clients.size,
    newClients: [...clients].filter((k) => !earlierPhones.has(k)).length,
    avgTicket: visits ? revenue / visits : 0,
    topServices: [...services]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    byStaff: [...staff].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.revenue - a.revenue),
    byWeekday,
    busiestHour,
  };
}

/** Owner only (RLS): the month's bookings plus which of its clients had been here before. */
export async function fetchMonthReport(tenantId: string, month: string): Promise<MonthReport> {
  const { start, end } = monthRange(month);
  const { data, error } = await supabase
    .from("appointments")
    .select("start_time,status,client_phone,services(name,price_bgn),staff(name)")
    .eq("tenant_id", tenantId)
    .gte("start_time", start)
    .lt("start_time", end)
    .limit(5000);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as ReportRow[];
  const phones = [
    ...new Set(
      rows
        .filter((r) => r.status === "completed")
        .map((r) => r.client_phone)
        .filter(Boolean) as string[],
    ),
  ];
  const earlier = new Set<string>();
  for (let i = 0; i < phones.length; i += 200) {
    const { data: prev } = await supabase
      .from("appointments")
      .select("client_phone")
      .eq("tenant_id", tenantId)
      .eq("status", "completed")
      .lt("start_time", start)
      .in("client_phone", phones.slice(i, i + 200))
      .limit(5000);
    for (const p of (prev ?? []) as { client_phone: string | null }[])
      earlier.add(phoneKey(p.client_phone));
  }
  return buildReport(rows, earlier);
}

export const thisMonth = () => sofiaParts().date.slice(0, 7);
export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}
const MONTHS = [
  "януари",
  "февруари",
  "март",
  "април",
  "май",
  "юни",
  "юли",
  "август",
  "септември",
  "октомври",
  "ноември",
  "декември",
];
export const monthLabel = (month: string) =>
  `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

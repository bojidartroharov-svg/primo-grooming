import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL = "https://yzhkemedbnaozsxfycog.supabase.co";
export const SUPABASE_KEY = "sb_publishable_FwIKy7kfTn9f0cAJi32gkQ_Go0D727p";
export const TENANT_ID = "146862d5-6af1-49a2-bee8-524fd5a02e84";
export const TENANT_SLUG = "gentlemen";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

export type Tenant = { id: string; name: string; slug: string; phone: string | null; city: string | null; address?: string | null; latitude?: number | null; longitude?: number | null;
  opening_time?: string | null; closing_time?: string | null; working_days?: number[] | null; slot_interval_minutes?: number | null;
  daily_schedule?: import("./slots").WeekSchedule | null; rating?: number | null; google_reviews_url?: string | null; image_url?: string | null };
export type Service = { id: string | number; name: string; duration_minutes: number; price_bgn: number };
export type Staff = { id: string | number; name: string; bio?: string | null; avatar_url?: string | null };
export type Appointment = {
  id: string | number;
  start_time: string;
  client_name: string;
  client_phone: string;
  status: string;
  staff_id: string | number;
  services: { name: string; price_bgn: number } | null;
  staff: { name: string } | null;
};

async function unwrap<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

export const fetchTenant = (id: string = TENANT_ID) =>
  unwrap<Tenant>(supabase.from("tenants").select("*").eq("id", id).single());
export const fetchTenantBySlug = (slug: string) =>
  unwrap<Tenant>(supabase.from("tenants").select("*").eq("slug", slug).single());
export const fetchTenants = () => unwrap<Tenant[]>(supabase.from("tenants").select("*").order("name"));
export const fetchServices = (tenantId: string = TENANT_ID) =>
  unwrap<Service[]>(supabase.from("services").select("*").eq("tenant_id", tenantId).order("name"));
export const fetchStaff = (tenantId: string = TENANT_ID) =>
  unwrap<Staff[]>(supabase.from("staff").select("*").eq("tenant_id", tenantId).order("name"));

export function distanceMeters(a: [number, number], b: [number, number]) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function formatDistance(m: number) {
  return m < 1000 ? `на ${Math.round(m / 10) * 10} метра от вас` : `на ${(m / 1000).toFixed(1)} км от вас`;
}

export function dayRange(date: string) {
  const start = new Date(`${date}T00:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

export function todayStr() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function fetchAppointments(date: string, staffId: string, tenantId: string) {
  const { start, end } = dayRange(date);
  let q = supabase
    .from("appointments")
    .select("id,start_time,client_name,client_phone,status,staff_id,services(name,price_bgn),staff(name)")
    .eq("tenant_id", tenantId)
    .gte("start_time", start)
    .lt("start_time", end)
    .order("start_time");
  if (staffId !== "all") q = q.eq("staff_id", staffId);
  return unwrap<Appointment[]>(q as never);
}

export const formatBGN = (n: number) => `${Number(n).toFixed(2)} лв.`;

export async function fetchBusy(tenantId: string, staffId: string, date: string) {
  const { start, end } = dayRange(date);
  const rows = await unwrap<{ start_time: string; services: { duration_minutes: number } | null }[]>(
    supabase
      .from("appointments")
      .select("start_time,services(duration_minutes)")
      .eq("tenant_id", tenantId)
      .eq("staff_id", staffId)
      .neq("status", "canceled")
      .gte("start_time", start)
      .lt("start_time", end) as never,
  );
  return rows.map((r) => {
    const d = new Date(r.start_time);
    const s = d.getHours() * 60 + d.getMinutes();
    return { start: s, end: s + (r.services?.duration_minutes ?? 30) };
  });
}

const ADMIN_KEY = "admin_tenant_id";
export const getAdminTenant = () => (typeof window === "undefined" ? null : sessionStorage.getItem(ADMIN_KEY));
export const setAdminTenant = (id: string | null) =>
  id ? sessionStorage.setItem(ADMIN_KEY, id) : sessionStorage.removeItem(ADMIN_KEY);

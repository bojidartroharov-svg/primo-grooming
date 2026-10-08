import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL = "https://yzhkemedbnaozsxfycog.supabase.co";
export const SUPABASE_KEY = "sb_publishable_FwIKy7kfTn9f0cAJi32gkQ_Go0D727p";
export const TENANT_ID = "146862d5-6af1-49a2-bee8-524fd5a02e84";
export const TENANT_SLUG = "gentlemen";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

export type Tenant = { id: string; name: string; slug: string; phone: string | null; city: string | null };
export type Service = { id: string | number; name: string; duration_minutes: number; price_bgn: number };
export type Staff = { id: string | number; name: string };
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

export const fetchTenant = () =>
  unwrap<Tenant>(supabase.from("tenants").select("*").eq("id", TENANT_ID).single());
export const fetchServices = () =>
  unwrap<Service[]>(supabase.from("services").select("*").eq("tenant_id", TENANT_ID).order("name"));
export const fetchStaff = () =>
  unwrap<Staff[]>(supabase.from("staff").select("*").eq("tenant_id", TENANT_ID).order("name"));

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

export function fetchAppointments(date: string, staffId: string) {
  const { start, end } = dayRange(date);
  let q = supabase
    .from("appointments")
    .select("id,start_time,client_name,client_phone,status,staff_id,services(name,price_bgn),staff(name)")
    .eq("tenant_id", TENANT_ID)
    .gte("start_time", start)
    .lt("start_time", end)
    .order("start_time");
  if (staffId !== "all") q = q.eq("staff_id", staffId);
  return unwrap<Appointment[]>(q as never);
}

export const formatBGN = (n: number) => `${Number(n).toFixed(2)} лв.`;

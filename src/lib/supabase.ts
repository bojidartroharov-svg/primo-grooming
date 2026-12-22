import { createClient } from "@supabase/supabase-js";
import { sofiaDayRange, sofiaParts, todaySofia } from "./time";

export const SUPABASE_URL = "https://yzhkemedbnaozsxfycog.supabase.co";
export const SUPABASE_KEY = "sb_publishable_FwIKy7kfTn9f0cAJi32gkQ_Go0D727p";
export const TENANT_ID = "146862d5-6af1-49a2-bee8-524fd5a02e84";
export const TENANT_SLUG = "gentlemen";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export type Tenant = { id: string; name: string; slug: string; phone: string | null; city: string | null; address?: string | null; latitude?: number | null; longitude?: number | null;
  opening_time?: string | null; closing_time?: string | null; working_days?: number[] | null; slot_interval_minutes?: number | null;
  daily_schedule?: import("./slots").WeekSchedule | null; status?: string | null; owner_id?: string | null; rating?: number | null; google_reviews_url?: string | null; image_url?: string | null;
  plan_type?: string | null; billing_period?: string | null; subscription_status?: string | null; review_count?: number | null; category?: string | null;
  services?: { name: string; price_bgn: number; duration_minutes: number }[] };
export type Service = { id: string | number; name: string; duration_minutes: number; price_bgn: number };
export type Staff = { id: string | number; name: string; bio?: string | null; avatar_url?: string | null; schedule?: import("./slots").WeekSchedule | null; active?: boolean | null;
  user_id?: string | null; portfolio?: string[] | null; tenant_id?: string };
export type Appointment = {
  id: string | number;
  start_time: string;
  client_name: string;
  client_phone: string | null;
  status: string;
  staff_id: string | number;
  services: { name: string; price_bgn: number } | null;
  staff: { name: string } | null;
  /** Set when the visit belongs to a weekly / bi-weekly series. */
  series_id?: string | null;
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
export const fetchTenants = () => unwrap<Tenant[]>(supabase.from("tenants").select("*,services(name,price_bgn,duration_minutes)").eq("status", "approved").eq("subscription_status", "active").order("name").abortSignal(AbortSignal.timeout(8000)));
/** Shop + its services + its barbers in one request (one round-trip instead of two). */
export async function fetchShopPage(slug: string) {
  const row = await unwrap<Tenant & { services: Service[]; staff: Staff[] }>(
    supabase.from("tenants").select("*,services(*),staff(*)").eq("slug", slug).single(),
  );
  const { services, staff, ...tenant } = row;
  const byName = (x: { name: string }, y: { name: string }) => x.name.localeCompare(y.name, "bg");
  return { tenant: tenant as Tenant, services: [...(services ?? [])].sort(byName), staff: [...(staff ?? [])].sort(byName) };
}
/** A specialist with their salon and its services (public profile page). */
export async function fetchStaffPage(id: string) {
  const row = await unwrap<Staff & { tenant_id: string; tenants: Tenant & { services: Service[] } }>(
    supabase.from("staff").select("*,tenants(*,services(*))").eq("id", id).single(),
  );
  const { tenants, ...staff } = row;
  const { services, ...tenant } = tenants;
  return { staff: staff as Staff & { tenant_id: string }, tenant: tenant as Tenant, services: [...(services ?? [])].sort((a, b) => a.price_bgn - b.price_bgn) };
}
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

/** UTC bounds of a Sofia calendar day (shops are in Bulgaria, whatever the device time zone). */
export const dayRange = (date: string) => sofiaDayRange(date);

/** Today's date in Sofia. */
export const todayStr = () => todaySofia();

const APPT_COLS = "id,start_time,client_name,client_phone,status,staff_id,services(name,price_bgn),staff(name)";

export async function fetchAppointments(date: string, staffId: string, tenantId: string) {
  const { start, end } = dayRange(date);
  const query = (cols: string) => {
    let q = supabase.from("appointments").select(cols).eq("tenant_id", tenantId).gte("start_time", start).lt("start_time", end).order("start_time");
    if (staffId !== "all") q = q.eq("staff_id", staffId);
    return q;
  };
  const withSeries = await query(`${APPT_COLS},series_id`);
  // Before the recurring-bookings SQL is run there is no series_id column: fall back quietly.
  if (withSeries.error?.code === "42703") return unwrap<Appointment[]>(query(APPT_COLS) as never);
  if (withSeries.error) throw new Error(withSeries.error.message);
  return (withSeries.data ?? []) as unknown as Appointment[];
}

/** Prices are in euro (Bulgaria uses the euro since 1 Jan 2026). The column is still named price_bgn. */
export const formatPrice = (n: number) => `€${Number(n).toFixed(2)}`;

export async function fetchBusy(tenantId: string, staffId: string, date: string) {
  const { start, end } = dayRange(date);
  const rows = await unwrap<{ start_time: string; duration_minutes: number | null }[]>(
    supabase.rpc("get_busy", { p_tenant: tenantId, p_staff: staffId, p_from: start, p_to: end }) as never,
  );
  return rows.map((r) => {
    const s = sofiaParts(r.start_time).minutes;
    return { start: s, end: s + (r.duration_minutes ?? 30) };
  });
}

/* ---------- Owner accounts ---------- */
export const PENDING_SHOP_KEY = "pending_shop_registration";

export async function fetchMyTenant(userId: string) {
  const { data, error } = await supabase.from("tenants").select("*").eq("owner_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Tenant | null;
}

export async function isSuperAdmin() {
  const { data, error } = await supabase.rpc("is_super_admin");
  return !error && data === true;
}

type PendingShop = { shop: Record<string, unknown>; plan: Record<string, unknown> | null; fromAccount: boolean };

/** The shop saved at sign-up: this browser first, then the account itself (works on any device). */
async function readPendingShop(): Promise<PendingShop | null> {
  const raw = localStorage.getItem(PENDING_SHOP_KEY);
  if (raw) {
    const plan = localStorage.getItem("pending_shop_plan");
    return { shop: JSON.parse(raw), plan: plan ? JSON.parse(plan) : null, fromAccount: false };
  }
  const { data } = await supabase.auth.getUser();
  const meta = data.user?.user_metadata as { pending_shop?: Record<string, unknown>; pending_plan?: Record<string, unknown> } | undefined;
  return meta?.pending_shop ? { shop: meta.pending_shop, plan: meta.pending_plan ?? null, fromAccount: true } : null;
}

/** Creates the shop saved during sign-up (when email confirmation delayed the session). */
export async function finishPendingRegistration() {
  if (typeof window === "undefined") return false;
  const pending = await readPendingShop();
  if (!pending) return false;
  const { error } = await supabase.rpc("register_shop", pending.shop);
  if (error) { console.error("Pending registration error:", error); return false; }
  if (pending.plan) await supabase.rpc("set_my_plan", pending.plan);
  const { data: u } = await supabase.auth.getUser();
  const category = localStorage.getItem(PENDING_CATEGORY_KEY) ?? (u.user?.user_metadata as { pending_category?: string } | undefined)?.pending_category;
  if (category) await setMyCategory(category);
  localStorage.removeItem(PENDING_SHOP_KEY);
  localStorage.removeItem("pending_shop_plan");
  localStorage.removeItem(PENDING_CATEGORY_KEY);
  await supabase.auth.updateUser({ data: { pending_shop: null, pending_plan: null, pending_category: null } });
  return true;
}

export const PENDING_CATEGORY_KEY = "pending_shop_category";

/** Salon type (barbershop, hair, nails…) for the signed-in owner's salon. Ignored if the column isn't there yet. */
export async function setMyCategory(category: string) {
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  const { error } = await supabase.from("tenants").update({ category }).eq("owner_id", data.user.id);
  if (error) console.error("Category save error:", error.code);
}

export async function signOutOwner() {
  await supabase.auth.signOut();
}

/* ---------- Server-side first render ---------- */
/**
 * Runs a query during server rendering so the first HTML already contains the shops
 * (fast first paint, and Google can read them). Never blocks the page for long:
 * on timeout or error it returns null and the browser loads the data as before.
 */
export async function serverPrefetch<T>(load: () => Promise<T>, ms = 2500): Promise<T | null> {
  if (typeof window !== "undefined") return null; // client navigations use the query cache
  return prefetch(load, ms);
}

/** Like serverPrefetch, but also runs on client navigations (preloaded when a link is touched). */
export async function prefetch<T>(load: () => Promise<T>, ms = 2500): Promise<T | null> {
  try {
    return await Promise.race([load(), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
  } catch {
    return null;
  }
}

import { supabase } from "./supabase";

export type ClientVisit = { client_phone: string | null; status: string; start_time: string; services: { name: string } | null; staff: { name: string } | null };
export type ClientStats = { visits: number; noShows: number; canceled: number; lastVisit: string | null; history: ClientVisit[] };

/** Same person whatever way the number was written (+359…, 0…, spaces). */
export const phoneKey = (phone: string | null | undefined) => (phone ?? "").replace(/\D/g, "").slice(-9);

/** Visits, no-shows and cancellations per client (by phone), counting only bookings before `now`. */
export function summarizeClients(rows: ClientVisit[], now = Date.now()): Map<string, ClientStats> {
  const map = new Map<string, ClientStats>();
  for (const r of [...rows].sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time))) {
    const key = phoneKey(r.client_phone);
    if (key.length < 8) continue;
    const s = map.get(key) ?? { visits: 0, noShows: 0, canceled: 0, lastVisit: null, history: [] };
    if (Date.parse(r.start_time) < now) {
      if (r.status === "completed") { s.visits++; s.lastVisit ??= r.start_time; }
      if (r.status === "no_show") s.noShows++;
      if (r.status === "canceled" || r.status === "cancelled") s.canceled++;
      s.history.push(r);
    }
    map.set(key, s);
  }
  return map;
}

/** Past bookings of these clients at this salon (owner/staff only, by RLS). */
export async function fetchClientHistory(tenantId: string, phones: (string | null)[]): Promise<ClientVisit[]> {
  const variants = new Set<string>();
  for (const p of phones) {
    const k = phoneKey(p);
    if (k.length < 8) continue;
    variants.add(`0${k}`); variants.add(`+359${k}`); if (p) variants.add(p);
  }
  if (!variants.size) return [];
  const { data, error } = await supabase.from("appointments")
    .select("client_phone,status,start_time,services(name),staff(name)")
    .eq("tenant_id", tenantId).in("client_phone", [...variants]).order("start_time", { ascending: false }).limit(1000);
  return error || !data ? [] : (data as unknown as ClientVisit[]);
}

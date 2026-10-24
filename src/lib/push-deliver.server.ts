// Server-only: encrypts and delivers one Web Push message. Import dynamically inside handlers.
import { isPushEndpoint } from "./push-schema";

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

export async function deliverPush(sub: Sub, title: string, body: string): Promise<boolean> {
  const publicKey = process.env["VAPID_PUBLIC_KEY"];
  const privateKey = process.env["VAPID_PRIVATE_KEY"];
  const subject = process.env["VAPID_SUBJECT"];
  if (!publicKey || !privateKey || !subject || !isPushEndpoint(sub.endpoint)) return false;
  const { buildPushPayload } = await import("@block65/webcrypto-web-push");
  try {
    const payload = await buildPushPayload({ data: JSON.stringify({ title, body }), options: { ttl: 3600 } }, {
      endpoint: sub.endpoint, expirationTime: null, keys: { p256dh: sub.p256dh, auth: sub.auth },
    }, { publicKey, privateKey, subject });
    const res = await fetch(sub.endpoint, { ...payload, redirect: "manual", signal: AbortSignal.timeout(10000) });
    if (res.status === 404 || res.status === 410) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("push_subscriptions").delete().eq("id", sub.id);
    }
    return res.ok;
  } catch { return false; }
}

/** Reads a booking (and its shop name) privately from the shop database. */
export async function fetchShopBooking(bookingId: string, tenantId: string) {
  const key = process.env["SHOP_DB_SERVICE_KEY"];
  if (!key) return null;
  const { SUPABASE_URL } = await import("./supabase");
  const headers = new Headers({ apikey: key });
  if (!key.startsWith("sb_")) headers.set("Authorization", `Bearer ${key}`);
  const q = new URLSearchParams({ id: `eq.${bookingId}`, tenant_id: `eq.${tenantId}`, select: "client_phone,start_time,status,tenants(name)", limit: "1" });
  const res = await fetch(`${SUPABASE_URL}/rest/v1/appointments?${q}`, { headers });
  if (!res.ok) return null;
  const rows = await res.json() as { client_phone: string; start_time: string; status: string; tenants: { name: string } | null }[];
  return rows[0] ?? null;
}

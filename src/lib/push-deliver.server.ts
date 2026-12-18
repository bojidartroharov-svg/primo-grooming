// Server-only: encrypts and delivers one Web Push message. Import dynamically inside handlers.
import { isPushEndpoint, cleanVapidSubject, pushProvider, type PushDelivery } from "./push-schema";

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

export async function deliverPush(sub: Sub, title: string, body: string, url?: string): Promise<boolean> {
  return (await deliverPushResult(sub, title, body, url)).ok;
}

export async function deliverPushResult(sub: Sub, title: string, body: string, url?: string): Promise<PushDelivery> {
  const provider = pushProvider(sub.endpoint);
  const publicKey = process.env["VAPID_PUBLIC_KEY"];
  const privateKey = process.env["VAPID_PRIVATE_KEY"];
  const subject = cleanVapidSubject(process.env["VAPID_SUBJECT"]);
  if (!publicKey || !privateKey || !subject || !isPushEndpoint(sub.endpoint)) return { ok: false, provider, status: null, reason: "not configured" };
  try {
    const { buildPushPayload } = await import("@block65/webcrypto-web-push");
    const payload = await buildPushPayload({ data: JSON.stringify(url ? { title, body, url } : { title, body }), options: { ttl: 3600 } }, {
      endpoint: sub.endpoint, expirationTime: null, keys: { p256dh: sub.p256dh, auth: sub.auth },
    }, { publicKey, privateKey, subject });
    const res = await fetch(sub.endpoint, { ...payload, redirect: "manual", signal: AbortSignal.timeout(10000) });
    if (res.ok) return { ok: true, provider, status: res.status, reason: null };
    throw { statusCode: res.status, body: await res.text() };
  } catch (error) {
    const failure = typeof error === "object" && error !== null ? error as { statusCode?: unknown; body?: unknown } : {};
    const statusCode = Number(failure.statusCode) || null;
    // Provider responses may echo private subscription URLs or keys.
    let body = typeof failure.body === "string" ? failure.body : "No provider response body";
    for (const secret of [sub.endpoint, sub.p256dh, sub.auth, privateKey]) {
      if (secret) body = body.split(secret).join("[redacted]");
    }
    body = body.replace(/https?:\/\/\S+|Bearer\s+\S+|\+?\d{10,}/gi, "[redacted]").slice(0, 2048);
    console.error("Web Push delivery failed", { statusCode, body });
    if (statusCode === 404 || statusCode === 410) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error: deleteError } = await supabaseAdmin.from("push_subscriptions").delete().eq("id", sub.id);
        if (deleteError) console.error("Invalid push subscription cleanup failed", { code: deleteError.code });
      } catch {
        console.error("Invalid push subscription cleanup failed");
      }
    }
    let reason: string | null = null;
    try { reason = (JSON.parse(body) as { reason?: string }).reason ?? null; } catch { /* plain-text body */ }
    return { ok: false, provider, status: statusCode, reason };
  }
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

/* ---------- New booking → owner's phone ---------- */
async function shopDb(path: string, init: RequestInit = {}) {
  const key = process.env["SHOP_DB_SERVICE_KEY"];
  if (!key) return null;
  const { SUPABASE_URL } = await import("./supabase");
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  if (!key.startsWith("sb_")) headers.set("Authorization", `Bearer ${key}`);
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers });
}

type NewBooking = { client_name: string; start_time: string; created_at?: string; owner_alerted?: boolean;
  services: { name: string } | null; staff: { name: string } | null };

/** Sends "new booking" to every phone the salon owner enabled. Once per booking, only right after it is made. */
export async function notifyOwnersOfBooking(bookingId: string, tenantId: string): Promise<{ sent: number; skipped?: string }> {
  const q = new URLSearchParams({ id: `eq.${bookingId}`, tenant_id: `eq.${tenantId}`, limit: "1",
    select: "client_name,start_time,created_at,owner_alerted,services(name),staff(name)" });
  const res = await shopDb(`appointments?${q}`);
  if (!res) return { sent: 0, skipped: "not configured" };
  if (!res.ok) return { sent: 0, skipped: `lookup ${res.status}` };
  const booking = ((await res.json()) as NewBooking[])[0];
  if (!booking) return { sent: 0, skipped: "no booking" };
  if (booking.owner_alerted) return { sent: 0, skipped: "already" };
  if (booking.created_at && Date.now() - Date.parse(booking.created_at) > 15 * 60_000) return { sent: 0, skipped: "old" };

  // Claim the alert first so a repeated call can't send it twice.
  const claim = await shopDb(`appointments?id=eq.${bookingId}&owner_alerted=is.false`, {
    method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ owner_alerted: true }),
  });
  if (claim && claim.ok && ((await claim.json()) as unknown[]).length === 0) return { sent: 0, skipped: "already" };

  const subsRes = await shopDb(`owner_push_subscriptions?tenant_id=eq.${tenantId}&select=id,endpoint,p256dh,auth`);
  if (!subsRes?.ok) return { sent: 0, skipped: "no subscriptions table" };
  const subs = (await subsRes.json()) as Sub[];
  const { newBookingMessage } = await import("./owner-alerts");
  const { title, body } = newBookingMessage(booking);
  let sent = 0;
  for (const sub of subs) {
    const r = await deliverPushResult(sub, title, body, "/admin");
    if (r.ok) sent++;
    else if (r.status === 404 || r.status === 410) await shopDb(`owner_push_subscriptions?id=eq.${sub.id}`, { method: "DELETE" });
  }
  return { sent };
}

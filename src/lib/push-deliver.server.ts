// Server-only: encrypts and delivers one Web Push message. Import dynamically inside handlers.
import { isPushEndpoint, cleanVapidSubject, pushProvider, type PushDelivery } from "./push-schema";

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

export async function deliverPush(sub: Sub, title: string, body: string): Promise<boolean> {
  return (await deliverPushResult(sub, title, body)).ok;
}

export async function deliverPushResult(sub: Sub, title: string, body: string): Promise<PushDelivery> {
  const provider = pushProvider(sub.endpoint);
  const publicKey = process.env["VAPID_PUBLIC_KEY"];
  const privateKey = process.env["VAPID_PRIVATE_KEY"];
  const subject = cleanVapidSubject(process.env["VAPID_SUBJECT"]);
  if (!publicKey || !privateKey || !subject || !isPushEndpoint(sub.endpoint)) return { ok: false, provider, status: null, reason: "not configured" };
  try {
    const { buildPushPayload } = await import("@block65/webcrypto-web-push");
    const payload = await buildPushPayload({ data: JSON.stringify({ title, body }), options: { ttl: 3600 } }, {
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

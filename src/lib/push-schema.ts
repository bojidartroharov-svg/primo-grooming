import { z } from "zod";

export function normalizePushPhone(phone: string) {
  const compact = phone.replace(/\s+/g, "");
  if (!/^(\+359|0)8[7-9]\d{7}$/.test(compact)) throw new Error("Невалиден телефонен номер.");
  return compact.startsWith("0") ? `+359${compact.slice(1)}` : compact;
}

export function isPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname;
    return url.protocol === "https:" && !url.username && !url.password && !url.hash && (!url.port || url.port === "443") &&
      (host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com" || host === "web.push.apple.com" ||
       host === "wns.windows.com" || host.endsWith(".wns.windows.com"));
  } catch { return false; }
}

export const pushSubscriptionInput = z.object({
  booking_id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  phone_number: z.string().max(20).transform(normalizePushPhone),
  endpoint: z.string().max(2048).refine(isPushEndpoint, "Неподдържана услуга за известия."),
  p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
  auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
});

export const pushMessageInput = z.object({
  tenant_id: z.string().uuid(),
  phone_number: z.string().max(20).transform(normalizePushPhone),
  message: z.string().trim().min(1).max(500),
});
export type PushDelivery = { ok: boolean; provider: "apple" | "google" | "mozilla" | "windows" | "other"; status: number | null; reason: string | null };

export function pushProvider(endpoint: string): PushDelivery["provider"] {
  const host = (() => { try { return new URL(endpoint).hostname; } catch { return ""; } })();
  if (host === "web.push.apple.com") return "apple";
  if (host === "fcm.googleapis.com") return "google";
  if (host.endsWith("mozilla.com")) return "mozilla";
  if (host.endsWith("windows.com")) return "windows";
  return "other";
}

/** Apple rejects VAPID subjects like "mailto: <a@b.bg>" with BadJwtToken; normalize to "mailto:a@b.bg". */
export function cleanVapidSubject(subject: string | undefined): string | undefined {
  if (!subject) return subject;
  const s = subject.replace(/[\s<>]+/g, "");
  return s || undefined;
}

const PROVIDER_LABEL: Record<PushDelivery["provider"], string> = { apple: "Apple (iPhone)", google: "Google (Android/Chrome)", mozilla: "Firefox", windows: "Windows", other: "Устройство" };

/** One plain line per device for the owner's schedule toast. */
export function describeDelivery(d: PushDelivery): string {
  const who = PROVIDER_LABEL[d.provider];
  if (d.ok) return `${who}: прието ✓`;
  if (d.status === 404 || d.status === 410) return `${who}: абонаментът е изтекъл (премахнат)`;
  return `${who}: отказано${d.status ? ` (${d.status}${d.reason ? ` ${d.reason}` : ""})` : ""}`;
}

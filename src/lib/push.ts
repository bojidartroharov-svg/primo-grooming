import { getPushPublicKey, savePushSubscription } from "./push.functions";

export type PushState = "idle" | "pending" | "enabled" | "denied" | "unsupported" | "error";
export type PushBooking = { booking_id: string; tenant_id: string; phone_number: string };

export function pushSupported() {
  return typeof window !== "undefined" && window.isSecureContext &&
    "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
}

// iOS Safari only allows Web Push inside the installed home-screen app.
export function isIOSNotStandalone(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean; platform?: string; maxTouchPoints?: number };
  const ua = nav.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1);
  return isIOS && nav.standalone !== true;
}

// Base64url VAPID key -> bytes (adds the padding atob requires).
export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const clean = base64String.trim();
  const padding = "=".repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// Subscription key bytes -> unpadded base64url (format Web Push senders expect).
export function bufferToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return "";
  let bin = "";
  for (const b of new Uint8Array(buf)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array) {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

type BrowserSub = { endpoint: string; p256dh: string; auth: string };

/** Asks for permission and returns this browser's push subscription (or why it could not). */
async function subscribeBrowser(getKey: () => Promise<{ publicKey: string | null }>): Promise<BrowserSub | PushState> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const { publicKey } = await getKey();
  if (!publicKey) throw new Error("Известията още не са настроени (липсва VAPID ключ).");
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "idle";
  // Messaging only: this worker never intercepts requests or caches the app.
  await navigator.serviceWorker.register("/push-notifications-sw.js", { scope: "/" });
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Service worker timeout")), 10000)),
  ]);
  const applicationServerKey = urlBase64ToUint8Array(publicKey);
  let subscription = await registration.pushManager.getSubscription();
  // Re-subscribe if an old subscription was made with a different VAPID key.
  if (subscription && !sameKey(subscription.options.applicationServerKey, applicationServerKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: applicationServerKey as BufferSource,
  });
  const endpoint = subscription.endpoint;
  const p256dh = bufferToBase64Url(subscription.getKey("p256dh"));
  const auth = bufferToBase64Url(subscription.getKey("auth"));
  if (!endpoint || !p256dh || !auth) throw new Error("Непълен push абонамент.");
  return { endpoint, p256dh, auth };
}

export async function enableBookingPush(
  booking: PushBooking,
  getKey: () => Promise<{ publicKey: string | null }> = getPushPublicKey,
  save: (input: { data: PushBooking & { endpoint: string; p256dh: string; auth: string } }) => Promise<{ saved: boolean; error?: string }> = savePushSubscription,
): Promise<PushState> {
  try {
    const sub = await subscribeBrowser(getKey);
    if (typeof sub === "string") return sub;
    const result = await save({ data: { ...booking, ...sub } });
    if (!result.saved) throw new Error(result.error || "Записът на абонамента е неуспешен.");
    return "enabled";
  } catch (err) {
    console.error("Включването на известията е неуспешно.");
    throw err;
  }
}

/** Owner: this phone gets a push for every new booking in the salon. */
export async function enableOwnerPush(
  tenantId: string,
  save: (row: BrowserSub & { tenant_id: string }) => Promise<void>,
  getKey: () => Promise<{ publicKey: string | null }> = getPushPublicKey,
): Promise<PushState> {
  const sub = await subscribeBrowser(getKey);
  if (typeof sub === "string") return sub;
  await save({ ...sub, tenant_id: tenantId });
  return "enabled";
}

// Manual owner send: POST to the delivery endpoint. On any error or non-200
// status the exact response text becomes the thrown error message.
export type SendNotificationResult = { sent: number; failed: number; results: import("./push-schema").PushDelivery[] };
export type SendNotificationInput = { tenant_id: string; phone_number: string; message: string; accessToken: string };

export async function sendOwnerNotification(
  input: SendNotificationInput,
  doFetch: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<SendNotificationResult> {
  let res: Response;
  try {
    res = await doFetch("/api/public/send-notification", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${input.accessToken}` },
      body: JSON.stringify({ tenant_id: input.tenant_id, phone_number: input.phone_number, message: input.message }),
    });
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : String(err));
  }
  const text = await res.text();
  if (!res.ok) throw new Error(errorText(text));
  try {
    const body = JSON.parse(text) as SendNotificationResult;
    return { sent: body.sent ?? 0, failed: body.failed ?? 0, results: body.results ?? [] };
  } catch {
    throw new Error(errorText(text));
  }
}

function errorText(text: string): string {
  try {
    const body = JSON.parse(text) as { error?: unknown; message?: unknown };
    if (typeof body.error === "string") return body.error;
    if (typeof body.message === "string") return body.message;
    if (body.error && typeof body.error === "object" && typeof (body.error as { message?: unknown }).message === "string") {
      return (body.error as { message: string }).message;
    }
  } catch {
    // plain-text body: show it verbatim
  }
  return text;
}

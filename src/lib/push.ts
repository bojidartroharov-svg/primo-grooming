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

export async function enableBookingPush(
  booking: PushBooking,
  getKey: () => Promise<{ publicKey: string | null }> = getPushPublicKey,
  save: (input: { data: PushBooking & { endpoint: string; p256dh: string; auth: string } }) => Promise<{ saved: boolean }> = savePushSubscription,
): Promise<PushState> {
  try {
    if (!pushSupported()) return "unsupported";
    if (Notification.permission === "denied") return "denied";
    const { publicKey } = await getKey();
    if (!publicKey) throw new Error("VAPID_PUBLIC_KEY не е зададен.");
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
    const sub = subscription;
    const endpoint = sub.endpoint;
    const p256dh = bufferToBase64Url(sub.getKey("p256dh"));
    const auth = bufferToBase64Url(sub.getKey("auth"));
    if (!endpoint || !p256dh || !auth) throw new Error("Непълен push абонамент.");
    await save({ data: { ...booking, endpoint, p256dh, auth } });
    console.log("Успешно записан абонамент в Supabase:", sub);
    return "enabled";
  } catch (err) {
    console.error("Грешка при запис:", err);
    throw err;
  }
}

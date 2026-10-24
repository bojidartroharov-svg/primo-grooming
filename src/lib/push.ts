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

export async function enableBookingPush(
  booking: PushBooking,
  getKey: () => Promise<{ publicKey: string | null }> = getPushPublicKey,
  save: (input: { data: PushBooking & { endpoint: string; p256dh: string; auth: string } }) => Promise<{ saved: boolean }> = savePushSubscription,
): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const { publicKey } = await getKey();
  if (!publicKey) throw new Error("Известията още не са настроени.");
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "idle";
  // Messaging only: this worker never intercepts requests or caches the app.
  const registration = await navigator.serviceWorker.register("/push-notifications-sw.js", { scope: "/" });
  if (!registration.active) {
    await new Promise<void>((resolve, reject) => {
      const worker = registration.installing ?? registration.waiting;
      if (!worker) { reject(new Error("Известията не могат да бъдат включени.")); return; }
      const timeout = setTimeout(() => reject(new Error("Опитайте отново.")), 10000);
      const check = () => {
        if (worker.state === "activated") { clearTimeout(timeout); worker.removeEventListener("statechange", check); resolve(); }
        if (worker.state === "redundant") { clearTimeout(timeout); reject(new Error("Опитайте отново.")); }
      };
      worker.addEventListener("statechange", check);
      check();
    });
  }
  const bytes = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const subscription = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: bytes,
  });
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.["p256dh"] || !json.keys["auth"]) throw new Error("Неуспешно включване на известията.");
  await save({ data: { ...booking, endpoint: json.endpoint, p256dh: json.keys["p256dh"], auth: json.keys["auth"] } });
  return "enabled";
}
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isPushEndpoint, normalizePushPhone, pushMessageInput, pushSubscriptionInput } from "@/lib/push-schema";
vi.mock("@/lib/push.functions", () => ({ getPushPublicKey: vi.fn(), savePushSubscription: vi.fn() }));
import { enableBookingPush, isIOSNotStandalone } from "@/lib/push";

const booking = { booking_id: "146862d5-6af1-49a2-bee8-524fd5a02e84", tenant_id: "146862d5-6af1-49a2-bee8-524fd5a02e84", phone_number: "0888123456" };
const subscription = { endpoint: "https://fcm.googleapis.com/fcm/send/example", keys: { p256dh: "A".repeat(87), auth: "A".repeat(22) } };

describe("push security", () => {
  it("matches local and international Bulgarian phone formats", () => expect(normalizePushPhone("0888 123456")).toBe("+359888123456"));
  it("rejects invalid Bulgarian mobile numbers", () => expect(() => normalizePushPhone("0868123456")).toThrow());
  it("rejects arbitrary URLs and provider lookalikes", () => {
    expect(isPushEndpoint("http://127.0.0.1/push")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com.evil.example/push")).toBe(false);
    expect(isPushEndpoint("https://user:pass@fcm.googleapis.com/push")).toBe(false);
    expect(isPushEndpoint(subscription.endpoint)).toBe(true);
  });
  it("requires phone, endpoint and both encryption keys", () => {
    expect(pushSubscriptionInput.safeParse({ ...booking, ...subscription, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth }).success).toBe(true);
    expect(pushSubscriptionInput.safeParse({ ...booking, endpoint: subscription.endpoint }).success).toBe(false);
  });
  it("rejects sending without tenant isolation or with an empty message", () => {
    expect(pushMessageInput.safeParse({ phone_number: booking.phone_number, message: "test" }).success).toBe(false);
    expect(pushMessageInput.safeParse({ ...booking, message: " " }).success).toBe(false);
  });
});

describe("notification consent after booking", () => {
  const permission = vi.fn();
  const register = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "isSecureContext", { configurable: true, value: true });
    vi.stubGlobal("Notification", { permission: "default", requestPermission: permission });
    vi.stubGlobal("PushManager", class {});
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register } });
  });
  it("does not register or save after permission is denied", async () => {
    permission.mockResolvedValue("denied");
    const save = vi.fn();
    expect(await enableBookingPush(booking, vi.fn().mockResolvedValue({ publicKey: "AQID" }), save)).toBe("denied");
    expect(register).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });
  it("saves the exact phone and subscription only after approval", async () => {
    permission.mockResolvedValue("granted");
    const { urlBase64ToUint8Array } = await import("@/lib/push");
    const sub = {
      endpoint: subscription.endpoint,
      options: { applicationServerKey: urlBase64ToUint8Array("AQID").buffer },
      getKey: (k: "p256dh" | "auth") => urlBase64ToUint8Array(subscription.keys[k]).buffer,
    };
    const reg = { active: {}, pushManager: { getSubscription: vi.fn().mockResolvedValue(sub) } };
    register.mockResolvedValue(reg);
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register, ready: Promise.resolve(reg) } });
    const save = vi.fn().mockResolvedValue({ saved: true });
    expect(await enableBookingPush(booking, vi.fn().mockResolvedValue({ publicKey: "AQID" }), save)).toBe("enabled");
    expect(save).toHaveBeenCalledWith({ data: { ...booking, endpoint: subscription.endpoint, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth } });
  });
  it("does not report enabled when the backend rejects persistence", async () => {
    permission.mockResolvedValue("granted");
    const { urlBase64ToUint8Array } = await import("@/lib/push");
    const sub = {
      endpoint: subscription.endpoint,
      options: { applicationServerKey: urlBase64ToUint8Array("AQID").buffer },
      getKey: (k: "p256dh" | "auth") => urlBase64ToUint8Array(subscription.keys[k]).buffer,
    };
    const showNotification = vi.fn();
    const reg = { pushManager: { getSubscription: vi.fn().mockResolvedValue(sub) }, showNotification };
    register.mockResolvedValue(reg);
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register, ready: Promise.resolve(reg) } });
    await expect(enableBookingPush(booking, vi.fn().mockResolvedValue({ publicKey: "AQID" }),
      vi.fn().mockResolvedValue({ saved: false, error: "Записът е отказан. Код: 42501" })))
      .rejects.toThrow("Записът е отказан. Код: 42501");
    expect(showNotification).not.toHaveBeenCalled();
  });
});

describe("iOS home-screen hint", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("shows the Add to Home Screen hint for iOS Safari outside the installed app", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" });
    expect(isIOSNotStandalone()).toBe(true);
  });
  it("does not show the hint inside the installed app or on desktop", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1", standalone: true });
    expect(isIOSNotStandalone()).toBe(false);
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36" });
    expect(isIOSNotStandalone()).toBe(false);
  });
});
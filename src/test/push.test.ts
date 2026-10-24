import { beforeEach, describe, expect, it, vi } from "vitest";
import { isPushEndpoint, normalizePushPhone, pushMessageInput, pushSubscriptionInput } from "@/lib/push-schema";
vi.mock("@/lib/push.functions", () => ({ getPushPublicKey: vi.fn(), savePushSubscription: vi.fn() }));
import { enableBookingPush } from "@/lib/push";

const booking = { booking_id: "146862d5-6af1-49a2-bee8-524fd5a02e84", tenant_id: "146862d5-6af1-49a2-bee8-524fd5a02e84", phone_number: "0888123456" };
const subscription = { endpoint: "https://fcm.googleapis.com/fcm/send/example", keys: { p256dh: "A".repeat(87), auth: "B".repeat(22) } };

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
    register.mockResolvedValue({ active: {}, pushManager: { getSubscription: vi.fn().mockResolvedValue({ toJSON: () => subscription }) } });
    const save = vi.fn().mockResolvedValue({ saved: true });
    expect(await enableBookingPush(booking, vi.fn().mockResolvedValue({ publicKey: "AQID" }), save)).toBe("enabled");
    expect(save).toHaveBeenCalledWith({ data: { ...booking, endpoint: subscription.endpoint, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth } });
  });
});
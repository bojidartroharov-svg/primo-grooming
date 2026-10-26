import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ payload: vi.fn(), eq: vi.fn(), remove: vi.fn(), from: vi.fn() }));
vi.mock("@block65/webcrypto-web-push", () => ({ buildPushPayload: mocks.payload }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
import { deliverPush } from "@/lib/push-deliver.server";

const sub = { id: "expired-device", endpoint: "https://web.push.apple.com/example", p256dh: "private-sub-key", auth: "private-auth-key" };

describe("Web Push provider failures", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("VAPID_PUBLIC_KEY", "public");
    vi.stubEnv("VAPID_PRIVATE_KEY", "private-vapid");
    vi.stubEnv("VAPID_SUBJECT", "mailto:test@example.com");
    mocks.payload.mockResolvedValue({ method: "POST" });
    mocks.from.mockReturnValue({ delete: mocks.remove });
    mocks.remove.mockReturnValue({ eq: mocks.eq });
    mocks.eq.mockResolvedValue({ error: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it.each([404, 410])("deletes only the affected device on HTTP %i", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Expired subscription", { status })));
    expect(await deliverPush(sub, "Shop", "Reminder")).toBe(false);
    expect(console.error).toHaveBeenCalledWith("Web Push delivery failed", { statusCode: status, body: "Expired subscription" });
    expect(mocks.from).toHaveBeenCalledWith("push_subscriptions");
    expect(mocks.eq).toHaveBeenCalledWith("id", "expired-device");
  });
  it.each([404, 410])("also cleans up a thrown provider error %i", async (statusCode) => {
    mocks.payload.mockRejectedValue({ statusCode, body: "Gone" });
    expect(await deliverPush(sub, "Shop", "Reminder")).toBe(false);
    expect(mocks.eq).toHaveBeenCalledWith("id", "expired-device");
  });
  it("keeps subscriptions on temporary provider errors and redacts credentials", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(`Retry ${sub.endpoint} ${sub.p256dh} ${sub.auth} private-vapid`, { status: 503 })));
    expect(await deliverPush(sub, "Shop", "Reminder")).toBe(false);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith("Web Push delivery failed", { statusCode: 503, body: "Retry [redacted] [redacted] [redacted] [redacted]" });
  });
  it("returns successful delivery without deleting the device", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 201 })));
    expect(await deliverPush(sub, "Shop", "Reminder")).toBe(true);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });
});
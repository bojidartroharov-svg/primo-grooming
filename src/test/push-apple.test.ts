import { describe, it, expect } from "vitest";
import { pushSubscriptionInput } from "@/lib/push-schema";

describe("iOS push subscriptions", () => {
  it("accepts a full web.push.apple.com endpoint with keys", () => {
    const endpoint = "https://web.push.apple.com/QGx1c2VyLXRva2VuLWV4YW1wbGU-abc_123";
    const r = pushSubscriptionInput.parse({
      booking_id: "11111111-1111-4111-8111-111111111111",
      tenant_id: "22222222-2222-4222-8222-222222222222",
      phone_number: "0888123456",
      endpoint, p256dh: "B".repeat(87), auth: "a".repeat(22),
    });
    expect(r.endpoint).toBe(endpoint);
  });
});

import { bufferToBase64Url, urlBase64ToUint8Array } from "@/lib/push";
describe("key conversion", () => {
  it("round-trips a 65-byte p256dh key as 87 base64url chars", () => {
    const bytes = new Uint8Array(65).map((_, i) => (i * 37) % 256);
    const s = bufferToBase64Url(bytes.buffer);
    expect(s).toMatch(/^[A-Za-z0-9_-]{87}$/);
    expect(Array.from(urlBase64ToUint8Array(s))).toEqual(Array.from(bytes));
  });
});

import { cleanVapidSubject, describeDelivery } from "@/lib/push-schema";
describe("Apple VAPID subject", () => {
  it("strips spaces and angle brackets Apple rejects", () => {
    expect(cleanVapidSubject("mailto: <owner@shop.bg>")).toBe("mailto:owner@shop.bg");
  });
  it("labels Apple acceptance and rejection", () => {
    expect(describeDelivery({ ok: true, provider: "apple", status: 201, reason: null })).toBe("Apple (iPhone): прието ✓");
    expect(describeDelivery({ ok: false, provider: "apple", status: 403, reason: "BadJwtToken" })).toBe("Apple (iPhone): отказано (403 BadJwtToken)");
  });
});

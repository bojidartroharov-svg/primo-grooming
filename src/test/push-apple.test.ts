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

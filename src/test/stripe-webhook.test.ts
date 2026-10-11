import { describe, expect, it } from "vitest";
import { planFromAmount, verifyStripeSignature } from "@/lib/stripe-webhook";

describe("stripe webhook", () => {
  it("maps €20 monthly to pro", () => expect(planFromAmount(2000)).toEqual({ plan: "pro", billing: "monthly" }));
  it("maps €350 to premium yearly", () => expect(planFromAmount(35000)).toEqual({ plan: "premium", billing: "yearly" }));
  it("unknown amount gives null", () => expect(planFromAmount(999)).toBeNull());
  it("rejects a wrong signature", async () =>
    expect(await verifyStripeSignature("{}", `t=${Math.floor(Date.now() / 1000)},v1=abc`, "whsec_x")).toBe(false));
});

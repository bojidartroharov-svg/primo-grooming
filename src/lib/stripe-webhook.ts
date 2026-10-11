/** Pure helpers for the Stripe webhook (testable, no secrets). */
export type PlanId = "starter" | "pro" | "premium";

/** Maps a paid amount in euro cents to plan + billing period. */
export function planFromAmount(cents: number | null | undefined): { plan: PlanId; billing: "monthly" | "yearly" } | null {
  const map: Record<number, { plan: PlanId; billing: "monthly" | "yearly" }> = {
    1000: { plan: "starter", billing: "monthly" }, 10000: { plan: "starter", billing: "yearly" },
    2000: { plan: "pro", billing: "monthly" }, 20000: { plan: "pro", billing: "yearly" },
    3500: { plan: "premium", billing: "monthly" }, 35000: { plan: "premium", billing: "yearly" },
  };
  return cents != null ? map[cents] ?? null : null;
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** Verifies the Stripe-Signature header (HMAC-SHA256, 5 min tolerance). */
export async function verifyStripeSignature(body: string, header: string | null, secret: string, nowSec = Date.now() / 1000) {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(nowSec - Number(t)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`)));
  return sigs.some((s) => s === expected);
}

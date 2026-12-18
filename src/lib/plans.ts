export type PlanId = "starter" | "pro" | "premium";

export const PLANS: { id: PlanId; name: string; monthly: number; maxStaff: number; popular?: boolean; tagline: string; features: string[] }[] = [
  { id: "starter", name: "Старт", monthly: 10, maxStaff: 1, tagline: "За самостоятелни специалисти",
    features: ["1 специалист", "Маркер на картата", "Онлайн резервации", "Известия за нови резервации", "Отзиви от реални клиенти", "Качване на снимки и аватари"] },
  { id: "pro", name: "Про", monthly: 20, maxStaff: 5, popular: true, tagline: "За растящи салони",
    features: ["До 5 специалисти", "„Без предпочитание“ — първият свободен специалист"] },
  { id: "premium", name: "Премиум", monthly: 35, maxStaff: Infinity, tagline: "За водещи салони",
    features: ["Неограничен брой специалисти", "Приоритетна поддръжка", "Пълни персонализации"] },
];

/** Annual = 10 months (2 months free). */
export const yearlyPrice = (monthly: number) => monthly * 10;
export const formatEUR = (n: number) => `€${n}`;

export const isPlanId = (v: unknown): v is PlanId => v === "starter" || v === "pro" || v === "premium";
export const planOf = (v: unknown) => PLANS.find((p) => p.id === (isPlanId(v) ? v : "starter"))!;

export function canAddStaff(plan: unknown, currentCount: number) {
  return currentCount < planOf(plan).maxStaff;
}

export const PENDING_PLAN_KEY = "pending_shop_plan";

/** Stripe Payment Links per plan + billing. Missing ones fall back to the pricing page. */
export const PAYMENT_LINKS: Partial<Record<`${PlanId}_${"monthly" | "yearly"}`, string>> = {
  starter_monthly: "https://buy.stripe.com/test_6oU8wR9Qcaal6Pn175bjW00",
  pro_monthly: "https://buy.stripe.com/test_fZueVfe6s1DPgpX031bjW01",
  premium_monthly: "https://buy.stripe.com/test_5kQ00laUg6Y94HfcPNbjW02",
};
export function paymentLink(plan: unknown, billing: unknown, tenantId?: string, email?: string) {
  const base = PAYMENT_LINKS[`${planOf(plan).id}_${billing === "yearly" ? "yearly" : "monthly"}`];
  if (!base) return null;
  const u = new URL(base);
  if (tenantId) u.searchParams.set("client_reference_id", tenantId);
  if (email) u.searchParams.set("prefilled_email", email);
  return u.toString();
}

/** How many barbers must be switched off to fit the plan (0 = fits). */
export const staffOverLimit = (plan: unknown, activeCount: number) =>
  Math.max(0, activeCount - planOf(plan).maxStaff);
